// estoque.ts — núcleo do ARA 633 Ponte de Estoque.
//
// Sincroniza saldos entre canais (loja física, site, marketplace) a
// partir de um JSON local. Modelo, sem mágica:
//
//   disponivel   = fisico − reservas (todos os canais)
//   distribuivel = max(0, disponivel − reserva de segurança do SKU)
//   cota(canal)  = rateio do distribuível pela participação do canal
//                  (maior resto, desempate pela ordem dos canais)
//   alvo(canal)  = max(0, cota − reserva de segurança do canal)
//
// Divergência = anunciado − alvo (positivo: anuncia demais, risco de
// vender o que não há; negativo: anuncia de menos, venda perdida).
// Oversell = reservas acima do físico, ou soma dos anúncios acima do
// disponível real. O plano de ajustes é determinístico: primeiro
// reduz quem anuncia demais em SKU com oversell, depois as demais
// reduções, por último os aumentos — sempre na mesma ordem.
//
// Integração externa só existe se o usuário declarar URL/credencial
// no arquivo; mesmo assim NENHUMA conexão é feita nem fingida — a
// integração é só descrita, com o segredo mascarado (••••1234).

export class ErroEstoque extends Error {}

export interface CanalConfig {
  id: string;
  rotulo: string;
  participacao: number; // % do distribuível (soma deve dar 100)
  reservaSeguranca: number; // unidades retidas só neste canal
  integracao?: { url?: string; credencial?: string };
}

export interface ItemEntrada {
  sku: string;
  nome: string;
  fisico: number;
  reservaSeguranca?: number;
  canais: Record<string, { anunciado: number; reservado: number }>;
}

export interface EstoqueEntrada {
  dataReferencia: string;
  reservaSegurancaPadrao: number;
  canais: CanalConfig[];
  itens: ItemEntrada[];
}

export type StatusSku = "ok" | "divergente" | "risco-oversell" | "esgotado" | "na-reserva";

export interface CanalAnalise {
  canal: string;
  rotulo: string;
  anunciado: number;
  reservado: number;
  cota: number;
  reservaCanal: number;
  alvo: number;
  divergencia: number;
}

export interface SkuAnalise {
  sku: string;
  nome: string;
  fisico: number;
  reservadoTotal: number;
  disponivel: number;
  reservaSeguranca: number;
  distribuivel: number;
  anunciadoTotal: number;
  alvoTotal: number;
  excessoReservas: number;
  exposicaoAcimaDoDisponivel: number;
  status: StatusSku;
  canais: CanalAnalise[];
}

export interface Ajuste {
  ordem: number;
  prioridade: 1 | 2 | 3;
  sku: string;
  canal: string;
  rotuloCanal: string;
  de: number;
  para: number;
  delta: number;
  motivo: string;
}

export interface IntegracaoDescrita {
  canal: string;
  rotulo: string;
  declarada: boolean;
  url: string | null;
  credencialMascarada: string | null;
  estado: string;
}

export interface Relatorio {
  dataReferencia: string;
  canais: Array<{ id: string; rotulo: string; participacao: number }>;
  skus: SkuAnalise[];
  ajustes: Ajuste[];
  integracoes: IntegracaoDescrita[];
  estatisticas: {
    skus: number;
    ok: number;
    divergentes: number;
    riscoOversell: number;
    esgotados: number;
    naReserva: number;
    unidadesFisicas: number;
    unidadesReservadas: number;
    unidadesAnunciadas: number;
    unidadesAlvo: number;
    ajustes: number;
    reducoes: number;
    aumentos: number;
  };
}

export const ROTULO_STATUS: Record<StatusSku, string> = {
  ok: "OK",
  divergente: "DIVERGENTE",
  "risco-oversell": "RISCO DE OVERSELL",
  esgotado: "ESGOTADO",
  "na-reserva": "NA RESERVA DE SEGURANÇA",
};

function objeto(v: unknown, onde: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    throw new ErroEstoque(`${onde}: esperado objeto JSON`);
  }
  return v as Record<string, unknown>;
}

function inteiro(v: unknown, onde: string, minimo = 0): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < minimo) {
    throw new ErroEstoque(`${onde}: esperado inteiro >= ${minimo}, veio ${JSON.stringify(v)}`);
  }
  return v;
}

function texto(v: unknown, onde: string): string {
  if (typeof v !== "string" || v.trim() === "") {
    throw new ErroEstoque(`${onde}: esperado texto não vazio`);
  }
  return v.trim();
}

export function mascararCredencial(segredo: string): string {
  const s = segredo.trim();
  if (s.length <= 4) return "••••";
  return `••••${s.slice(-4)}`;
}

export function mascararSegredos(textoSaida: string): string {
  return textoSaida.replace(
    /\b(token|senha|password|secret|credencial|api[_-]?key)\s*[:=]\s*\S+/gi,
    (_m, chave: string) => `${chave}=••••`,
  );
}

export function validarEstoque(bruto: unknown): EstoqueEntrada {
  const raiz = objeto(bruto, "estoque");
  const dataReferencia = texto(raiz.dataReferencia ?? "sem data", "dataReferencia");
  const reservaSegurancaPadrao =
    raiz.reservaSegurancaPadrao === undefined
      ? 0
      : inteiro(raiz.reservaSegurancaPadrao, "reservaSegurancaPadrao");

  if (!Array.isArray(raiz.canais) || raiz.canais.length === 0) {
    throw new ErroEstoque("canais: esperado lista não vazia de canais");
  }
  const canais: CanalConfig[] = [];
  const ids = new Set<string>();
  for (const [i, brutoCanal] of raiz.canais.entries()) {
    const c = objeto(brutoCanal, `canais[${i}]`);
    const id = texto(c.id, `canais[${i}].id`);
    if (ids.has(id)) throw new ErroEstoque(`canal repetido: ${id}`);
    ids.add(id);
    const participacao = c.participacao;
    if (typeof participacao !== "number" || participacao < 0 || participacao > 100) {
      throw new ErroEstoque(`canais[${i}].participacao: esperado número entre 0 e 100`);
    }
    let integracao: CanalConfig["integracao"];
    if (c.integracao !== undefined && c.integracao !== null) {
      const g = objeto(c.integracao, `canais[${i}].integracao`);
      integracao = {};
      if (g.url !== undefined) {
        const url = texto(g.url, `canais[${i}].integracao.url`);
        let parsed: URL;
        try {
          parsed = new URL(url);
        } catch {
          throw new ErroEstoque(`canais[${i}].integracao.url: URL inválida`);
        }
        if (parsed.protocol !== "https:" && parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
          throw new ErroEstoque(`canais[${i}].integracao.url: use https (ou localhost)`);
        }
        if (parsed.username || parsed.password) {
          throw new ErroEstoque(`canais[${i}].integracao.url: não embuta credencial na URL`);
        }
        integracao.url = url;
      }
      if (g.credencial !== undefined) {
        integracao.credencial = texto(g.credencial, `canais[${i}].integracao.credencial`);
      }
    }
    canais.push({
      id,
      rotulo: c.rotulo === undefined ? id : texto(c.rotulo, `canais[${i}].rotulo`),
      participacao,
      reservaSeguranca:
        c.reservaSeguranca === undefined
          ? 0
          : inteiro(c.reservaSeguranca, `canais[${i}].reservaSeguranca`),
      integracao,
    });
  }
  const somaParticipacao = canais.reduce((s, c) => s + c.participacao, 0);
  if (Math.abs(somaParticipacao - 100) > 0.001) {
    throw new ErroEstoque(
      `participações dos canais somam ${somaParticipacao}%, precisam somar 100%`,
    );
  }

  if (!Array.isArray(raiz.itens) || raiz.itens.length === 0) {
    throw new ErroEstoque("itens: esperado lista não vazia de SKUs");
  }
  const itens: ItemEntrada[] = [];
  const skusVistos = new Set<string>();
  for (const [i, brutoItem] of raiz.itens.entries()) {
    const item = objeto(brutoItem, `itens[${i}]`);
    const sku = texto(item.sku, `itens[${i}].sku`);
    if (skusVistos.has(sku)) throw new ErroEstoque(`SKU repetido: ${sku}`);
    skusVistos.add(sku);
    const canaisItemBruto = objeto(item.canais ?? {}, `itens[${i}].canais`);
    for (const id of Object.keys(canaisItemBruto)) {
      if (!ids.has(id)) throw new ErroEstoque(`itens[${i}] (${sku}): canal desconhecido "${id}"`);
    }
    const canaisItem: ItemEntrada["canais"] = {};
    for (const canal of canais) {
      const dados = canaisItemBruto[canal.id];
      if (dados === undefined) {
        canaisItem[canal.id] = { anunciado: 0, reservado: 0 };
      } else {
        const d = objeto(dados, `itens[${i}].canais.${canal.id}`);
        canaisItem[canal.id] = {
          anunciado: inteiro(d.anunciado ?? 0, `itens[${i}].canais.${canal.id}.anunciado`),
          reservado: inteiro(d.reservado ?? 0, `itens[${i}].canais.${canal.id}.reservado`),
        };
      }
    }
    itens.push({
      sku,
      nome: item.nome === undefined ? sku : texto(item.nome, `itens[${i}].nome`),
      fisico: inteiro(item.fisico, `itens[${i}].fisico`),
      reservaSeguranca:
        item.reservaSeguranca === undefined
          ? undefined
          : inteiro(item.reservaSeguranca, `itens[${i}].reservaSeguranca`),
      canais: canaisItem,
    });
  }
  itens.sort((a, b) => a.sku.localeCompare(b.sku));
  return { dataReferencia, reservaSegurancaPadrao, canais, itens };
}

/** Rateio por maior resto; empate resolvido pela ordem dos canais. */
export function ratear(total: number, participacoes: number[]): number[] {
  const exatas = participacoes.map((p) => (total * p) / 100);
  const cotas = exatas.map((v) => Math.floor(v));
  let resto = total - cotas.reduce((s, v) => s + v, 0);
  const ordem = exatas
    .map((v, i) => ({ i, fracao: v - Math.floor(v) }))
    .sort((a, b) => b.fracao - a.fracao || a.i - b.i);
  for (const { i } of ordem) {
    if (resto <= 0) break;
    cotas[i] += 1;
    resto -= 1;
  }
  return cotas;
}

export function analisar(estoque: EstoqueEntrada): Relatorio {
  const skus: SkuAnalise[] = estoque.itens.map((item) => {
    const reservadoTotal = estoque.canais.reduce(
      (s, c) => s + item.canais[c.id].reservado,
      0,
    );
    const disponivel = item.fisico - reservadoTotal;
    const reservaSeguranca = item.reservaSeguranca ?? estoque.reservaSegurancaPadrao;
    const distribuivel = Math.max(0, disponivel - reservaSeguranca);
    const cotas = ratear(
      distribuivel,
      estoque.canais.map((c) => c.participacao),
    );
    const canais: CanalAnalise[] = estoque.canais.map((canal, i) => {
      const alvo = Math.max(0, cotas[i] - canal.reservaSeguranca);
      const anunciado = item.canais[canal.id].anunciado;
      return {
        canal: canal.id,
        rotulo: canal.rotulo,
        anunciado,
        reservado: item.canais[canal.id].reservado,
        cota: cotas[i],
        reservaCanal: canal.reservaSeguranca,
        alvo,
        divergencia: anunciado - alvo,
      };
    });
    const anunciadoTotal = canais.reduce((s, c) => s + c.anunciado, 0);
    const alvoTotal = canais.reduce((s, c) => s + c.alvo, 0);
    const excessoReservas = Math.max(0, reservadoTotal - item.fisico);
    const exposicaoAcimaDoDisponivel = Math.max(0, anunciadoTotal - Math.max(0, disponivel));
    let status: StatusSku;
    if (excessoReservas > 0 || exposicaoAcimaDoDisponivel > 0) status = "risco-oversell";
    else if (disponivel <= 0) status = "esgotado";
    else if (disponivel <= reservaSeguranca) status = "na-reserva";
    else if (canais.some((c) => c.divergencia !== 0)) status = "divergente";
    else status = "ok";
    return {
      sku: item.sku,
      nome: item.nome,
      fisico: item.fisico,
      reservadoTotal,
      disponivel,
      reservaSeguranca,
      distribuivel,
      anunciadoTotal,
      alvoTotal,
      excessoReservas,
      exposicaoAcimaDoDisponivel,
      status,
      canais,
    };
  });

  // Plano determinístico: 1) reduzir em SKU com oversell, 2) demais
  // reduções, 3) aumentos. Dentro da prioridade: SKU, ordem do canal.
  const ordemCanal = new Map(estoque.canais.map((c, i) => [c.id, i]));
  const brutos: Array<Omit<Ajuste, "ordem">> = [];
  for (const sku of skus) {
    for (const canal of sku.canais) {
      if (canal.divergencia === 0) continue;
      const reducao = canal.divergencia > 0;
      const prioridade: Ajuste["prioridade"] =
        reducao && sku.status === "risco-oversell" ? 1 : reducao ? 2 : 3;
      brutos.push({
        prioridade,
        sku: sku.sku,
        canal: canal.canal,
        rotuloCanal: canal.rotulo,
        de: canal.anunciado,
        para: canal.alvo,
        delta: canal.alvo - canal.anunciado,
        motivo: reducao
          ? sku.status === "risco-oversell"
            ? `anuncia ${canal.divergencia} acima do alvo em SKU com risco de oversell`
            : `anuncia ${canal.divergencia} acima do alvo (físico − reservas − segurança, rateado)`
          : `anuncia ${-canal.divergencia} abaixo do alvo — venda represada neste canal`,
      });
    }
  }
  brutos.sort(
    (a, b) =>
      a.prioridade - b.prioridade ||
      a.sku.localeCompare(b.sku) ||
      (ordemCanal.get(a.canal) ?? 0) - (ordemCanal.get(b.canal) ?? 0),
  );
  const ajustes: Ajuste[] = brutos.map((a, i) => ({ ordem: i + 1, ...a }));

  const integracoes: IntegracaoDescrita[] = estoque.canais.map((canal) => {
    const declarada = Boolean(canal.integracao?.url);
    return {
      canal: canal.id,
      rotulo: canal.rotulo,
      declarada,
      url: canal.integracao?.url ?? null,
      credencialMascarada: canal.integracao?.credencial
        ? mascararCredencial(canal.integracao.credencial)
        : null,
      estado: declarada
        ? "declarada pelo usuário — nenhuma conexão feita (plano é local; aplicar é manual)"
        : "não declarada — só arquivo local, sem integração",
    };
  });

  const contar = (s: StatusSku) => skus.filter((k) => k.status === s).length;
  return {
    dataReferencia: estoque.dataReferencia,
    canais: estoque.canais.map((c) => ({
      id: c.id,
      rotulo: c.rotulo,
      participacao: c.participacao,
    })),
    skus,
    ajustes,
    integracoes,
    estatisticas: {
      skus: skus.length,
      ok: contar("ok"),
      divergentes: contar("divergente"),
      riscoOversell: contar("risco-oversell"),
      esgotados: contar("esgotado"),
      naReserva: contar("na-reserva"),
      unidadesFisicas: skus.reduce((s, k) => s + k.fisico, 0),
      unidadesReservadas: skus.reduce((s, k) => s + k.reservadoTotal, 0),
      unidadesAnunciadas: skus.reduce((s, k) => s + k.anunciadoTotal, 0),
      unidadesAlvo: skus.reduce((s, k) => s + k.alvoTotal, 0),
      ajustes: ajustes.length,
      reducoes: ajustes.filter((a) => a.delta < 0).length,
      aumentos: ajustes.filter((a) => a.delta > 0).length,
    },
  };
}

export function sincronizar(bruto: unknown): Relatorio {
  return analisar(validarEstoque(bruto));
}

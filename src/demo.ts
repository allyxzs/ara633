// demo.ts — demonstração determinística e offline do ARA 633.
// Lê exemplo/estoque-exemplo.json (SKUs fictícios, data fixa
// 2026-12-15) e roda a mesma sincronização do comando principal.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sincronizar, mascararSegredos, ROTULO_STATUS } from "./estoque.ts";
import type { Relatorio } from "./estoque.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

export function entradaDemo(): unknown {
  return JSON.parse(readFileSync(join(RAIZ, "exemplo", "estoque-exemplo.json"), "utf8"));
}

export function executarDemo(): Relatorio {
  return sincronizar(entradaDemo());
}

export function relatorioTexto(r: Relatorio, titulo: string): string {
  const e = r.estatisticas;
  const linhas: string[] = [
    titulo,
    "Três prateleiras, um saldo só: loja, site e marketplace conferindo a mesma caixa.",
    "",
    `Data de referência: ${r.dataReferencia} · canais: ` +
      r.canais.map((c) => `${c.rotulo} ${c.participacao}%`).join(" · "),
    "",
    "Conferência por SKU (físico − reservas − segurança = distribuível, rateado):",
  ];
  for (const sku of r.skus) {
    linhas.push(
      `  ${sku.sku.padEnd(9)} ${sku.nome.padEnd(24)} físico ${String(sku.fisico).padStart(3)}` +
        ` · reservas ${sku.reservadoTotal} · segurança ${sku.reservaSeguranca}` +
        ` · distribuível ${sku.distribuivel} · anunciado ${sku.anunciadoTotal} → alvo ${sku.alvoTotal}` +
        `  [${ROTULO_STATUS[sku.status]}]`,
    );
    for (const c of sku.canais) {
      const sinal = c.divergencia > 0 ? `+${c.divergencia}` : `${c.divergencia}`;
      linhas.push(
        `      ${c.rotulo.padEnd(12)} anunciado ${String(c.anunciado).padStart(3)}` +
          ` · alvo ${String(c.alvo).padStart(3)} (cota ${c.cota} − reserva do canal ${c.reservaCanal})` +
          ` · divergência ${sinal}`,
      );
    }
    if (sku.excessoReservas > 0) {
      linhas.push(
        `      ⚠ reservas passam do físico em ${sku.excessoReservas} unidade(s) — oversell já contratado`,
      );
    }
    if (sku.exposicaoAcimaDoDisponivel > 0) {
      linhas.push(
        `      ⚠ soma dos anúncios passa do disponível real em ${sku.exposicaoAcimaDoDisponivel} unidade(s)`,
      );
    }
  }
  linhas.push("", "Plano de ajustes (nesta ordem — reduções de risco primeiro):");
  if (r.ajustes.length === 0) linhas.push("  nenhum ajuste: todos os canais já anunciam o alvo.");
  for (const a of r.ajustes) {
    linhas.push(
      `  ${String(a.ordem).padStart(2)}. [P${a.prioridade}] ${a.sku} · ${a.rotuloCanal}: ` +
        `${a.de} → ${a.para} (${a.delta > 0 ? "+" : ""}${a.delta}) — ${a.motivo}`,
    );
  }
  linhas.push("", "Integrações (declaradas no arquivo; nenhuma conexão é feita):");
  for (const i of r.integracoes) {
    linhas.push(
      `  ${i.rotulo.padEnd(12)} ${i.declarada ? i.url : "sem URL declarada"}` +
        `${i.credencialMascarada ? ` · credencial ${i.credencialMascarada}` : ""} — ${i.estado}`,
    );
  }
  linhas.push(
    "",
    `SKUs: ${e.skus} · ok ${e.ok} · divergentes ${e.divergentes} · risco de oversell ${e.riscoOversell}` +
      ` · esgotados ${e.esgotados} · na reserva ${e.naReserva}`,
    `Unidades: físico ${e.unidadesFisicas} · reservadas ${e.unidadesReservadas}` +
      ` · anunciadas ${e.unidadesAnunciadas} → alvo ${e.unidadesAlvo}`,
    `Ajustes: ${e.ajustes} (${e.reducoes} reduções, ${e.aumentos} aumento(s)) — aplicar é manual, canal a canal.`,
  );
  return mascararSegredos(linhas.join("\n")) + "\n";
}

export function relatorioDemo(r: Relatorio): string {
  return relatorioTexto(
    r,
    "ARA 633 · Ponte de Estoque — demonstração (offline, SKUs fictícios)",
  );
}

// estoque.test.ts — núcleo: divergência, oversell, reserva de
// segurança (SKU e canal), rateio e plano determinístico.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sincronizar,
  ratear,
  mascararCredencial,
  mascararSegredos,
  ErroEstoque,
} from "../src/estoque.ts";

function base(itens: unknown[], canais?: unknown[]) {
  return {
    dataReferencia: "2026-12-15",
    reservaSegurancaPadrao: 3,
    canais: canais ?? [
      { id: "loja", rotulo: "Loja física", participacao: 40, reservaSeguranca: 0 },
      { id: "site", rotulo: "Site", participacao: 35, reservaSeguranca: 1 },
      { id: "marketplace", rotulo: "Marketplace", participacao: 25, reservaSeguranca: 2 },
    ],
    itens,
  };
}

test("rateio por maior resto soma o total e desempata pela ordem", () => {
  assert.deepEqual(ratear(39, [40, 35, 25]), [15, 14, 10]);
  assert.deepEqual(ratear(10, [40, 35, 25]), [4, 4, 2]); // empate .5: site antes
  assert.deepEqual(ratear(0, [40, 35, 25]), [0, 0, 0]);
  assert.deepEqual(ratear(7, [50, 50]), [4, 3]);
});

test("SKU conferindo: alvo = cota − reserva do canal, status ok", () => {
  const r = sincronizar(
    base([
      {
        sku: "CAM-001", nome: "Camiseta", fisico: 50, reservaSeguranca: 5,
        canais: {
          loja: { anunciado: 15, reservado: 2 },
          site: { anunciado: 13, reservado: 3 },
          marketplace: { anunciado: 8, reservado: 1 },
        },
      },
    ]),
  );
  const sku = r.skus[0];
  assert.equal(sku.distribuivel, 39);
  assert.deepEqual(sku.canais.map((c) => c.alvo), [15, 13, 8]);
  assert.equal(sku.status, "ok");
  assert.equal(r.ajustes.length, 0);
});

test("reserva padrão do arquivo vale quando o SKU não declara a sua", () => {
  const r = sincronizar(
    base([
      {
        sku: "TEN-002", nome: "Tênis", fisico: 20,
        canais: {
          loja: { anunciado: 4, reservado: 1 },
          site: { anunciado: 5, reservado: 4 },
          marketplace: { anunciado: 2, reservado: 2 },
        },
      },
    ]),
  );
  assert.equal(r.skus[0].reservaSeguranca, 3);
  assert.equal(r.skus[0].distribuivel, 10);
  assert.equal(r.skus[0].status, "divergente");
  assert.deepEqual(
    r.ajustes.map((a) => [a.canal, a.de, a.para]),
    [["site", 5, 3], ["marketplace", 2, 0]],
  );
});

test("oversell: reservas acima do físico viram prioridade 1", () => {
  const r = sincronizar(
    base([
      {
        sku: "MOCH-003", nome: "Mochila", fisico: 8, reservaSeguranca: 2,
        canais: {
          loja: { anunciado: 3, reservado: 1 },
          site: { anunciado: 4, reservado: 5 },
          marketplace: { anunciado: 4, reservado: 4 },
        },
      },
      {
        sku: "MEI-006", nome: "Meia", fisico: 100, reservaSeguranca: 10,
        canais: {
          loja: { anunciado: 25, reservado: 5 },
          site: { anunciado: 27, reservado: 5 },
          marketplace: { anunciado: 18, reservado: 0 },
        },
      },
    ]),
  );
  const moch = r.skus.find((s) => s.sku === "MOCH-003")!;
  assert.equal(moch.status, "risco-oversell");
  assert.equal(moch.excessoReservas, 2);
  assert.equal(moch.exposicaoAcimaDoDisponivel, 11);
  // P1 (reduções do oversell) antes do P3 (aumento da meia)
  assert.deepEqual(r.ajustes.map((a) => a.prioridade), [1, 1, 1, 3]);
  assert.deepEqual(r.ajustes.map((a) => a.ordem), [1, 2, 3, 4]);
  assert.equal(r.ajustes[3].delta, 7);
});

test("exposição acima do disponível é oversell mesmo sem reserva excessiva", () => {
  const r = sincronizar(
    base([
      {
        sku: "X-1", nome: "Item", fisico: 10, reservaSeguranca: 0,
        canais: {
          loja: { anunciado: 10, reservado: 0 },
          site: { anunciado: 10, reservado: 0 },
          marketplace: { anunciado: 0, reservado: 0 },
        },
      },
    ]),
  );
  assert.equal(r.skus[0].excessoReservas, 0);
  assert.equal(r.skus[0].exposicaoAcimaDoDisponivel, 10);
  assert.equal(r.skus[0].status, "risco-oversell");
});

test("na reserva e esgotado têm status próprio e alvo zero", () => {
  const r = sincronizar(
    base([
      {
        sku: "GAR-004", nome: "Garrafa", fisico: 10, reservaSeguranca: 6,
        canais: {
          loja: { anunciado: 1, reservado: 2 },
          site: { anunciado: 2, reservado: 1 },
          marketplace: { anunciado: 0, reservado: 1 },
        },
      },
      {
        sku: "BON-005", nome: "Boné", fisico: 5, reservaSeguranca: 1,
        canais: {
          loja: { anunciado: 0, reservado: 2 },
          site: { anunciado: 0, reservado: 2 },
          marketplace: { anunciado: 0, reservado: 1 },
        },
      },
    ]),
  );
  assert.equal(r.skus.find((s) => s.sku === "GAR-004")!.status, "na-reserva");
  assert.equal(r.skus.find((s) => s.sku === "BON-005")!.status, "esgotado");
  assert.equal(r.estatisticas.naReserva, 1);
  assert.equal(r.estatisticas.esgotados, 1);
});

test("canal ausente no item conta como anunciado/reservado zero", () => {
  const r = sincronizar(
    base([{ sku: "A-1", nome: "A", fisico: 10, canais: { loja: { anunciado: 1, reservado: 0 } } }]),
  );
  assert.equal(r.skus[0].canais.length, 3);
  assert.equal(r.skus[0].canais[1].anunciado, 0);
});

test("validação recusa participações que não somam 100 e SKU repetido", () => {
  assert.throws(
    () => sincronizar(base([{ sku: "A", fisico: 1, canais: {} }], [
      { id: "loja", participacao: 50 },
      { id: "site", participacao: 40 },
    ])),
    ErroEstoque,
  );
  assert.throws(
    () => sincronizar(base([
      { sku: "A", fisico: 1, canais: {} },
      { sku: "A", fisico: 2, canais: {} },
    ])),
    /SKU repetido/,
  );
  assert.throws(
    () => sincronizar(base([{ sku: "A", fisico: -1, canais: {} }])),
    ErroEstoque,
  );
  assert.throws(
    () => sincronizar(base([{ sku: "A", fisico: 1, canais: { televendas: { anunciado: 1 } } }])),
    /canal desconhecido/,
  );
});

test("integração declarada é só descrita, com credencial mascarada", () => {
  const r = sincronizar(
    base(
      [{ sku: "A", fisico: 1, canais: {} }],
      [
        {
          id: "site", rotulo: "Site", participacao: 100,
          integracao: { url: "https://exemplo.invalid/estoque", credencial: "segredo-ficticio-9876" },
        },
      ],
    ),
  );
  assert.equal(r.integracoes[0].declarada, true);
  assert.equal(r.integracoes[0].credencialMascarada, "••••9876");
  assert.match(r.integracoes[0].estado, /nenhuma conexão feita/);
  assert.doesNotMatch(JSON.stringify(r), /segredo-ficticio/);
});

test("URL com credencial embutida ou http externo é recusada", () => {
  const item = [{ sku: "A", fisico: 1, canais: {} }];
  assert.throws(
    () => sincronizar(base(item, [
      { id: "site", participacao: 100, integracao: { url: "https://user:pass@exemplo.invalid/x" } },
    ])),
    /não embuta credencial/,
  );
  assert.throws(
    () => sincronizar(base(item, [
      { id: "site", participacao: 100, integracao: { url: "http://exemplo.invalid/x" } },
    ])),
    /use https/,
  );
});

test("máscaras de segredo", () => {
  assert.equal(mascararCredencial("abcdef1234"), "••••1234");
  assert.equal(mascararCredencial("abc"), "••••");
  assert.equal(mascararSegredos("token=xyz123 fim"), "token=•••• fim");
});

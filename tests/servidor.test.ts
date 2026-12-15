// servidor.test.ts — API JSON em 127.0.0.1, porta efêmera.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { criarServidor, PORTA_PADRAO } from "../src/servidor.ts";
import { entradaDemo } from "../src/demo.ts";

let servidor: Server;
let base: string;

async function chamar(caminho: string, metodo = "GET", corpo?: unknown) {
  const r = await fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { "content-type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  return { status: r.status, dados: (await r.json().catch(() => ({}))) as Record<string, any> };
}

before(async () => {
  servidor = criarServidor();
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve) => servidor.close(() => resolve()));
});

test("porta padrão é 6330", () => {
  assert.equal(PORTA_PADRAO, 6330);
});

test("GET / serve o corredor do almoxarifado sem CDN nem segredo", async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /corredor do almoxarifado/);
  assert.match(html, /LOJA FÍSICA/);
  assert.match(html, /MARKETPLACE/);
  assert.match(html, /Ficha de contagem/);
  assert.match(html, /••••9876/);
  assert.doesNotMatch(html, /segredo-ficticio/);
  assert.doesNotMatch(html, /https?:\/\/(?!127\.0\.0\.1)/);
});

test("health e demo", async () => {
  const health = await chamar("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.dados.ok, true);
  assert.equal(health.dados.agente, "ara633");
  assert.equal(health.dados.porta, 6330);
  const demo = await chamar("/api/demo");
  assert.equal(demo.status, 200);
  assert.equal(demo.dados.relatorio.estatisticas.skus, 6);
  assert.equal(demo.dados.relatorio.estatisticas.ajustes, 8);
  assert.doesNotMatch(JSON.stringify(demo.dados), /segredo-ficticio/);
});

test("POST /api/sincronizar aceita o estoque direto ou embrulhado", async () => {
  const direto = await chamar("/api/sincronizar", "POST", entradaDemo());
  assert.equal(direto.status, 200);
  assert.equal(direto.dados.relatorio.estatisticas.riscoOversell, 1);
  const embrulhado = await chamar("/api/sincronizar", "POST", { estoque: entradaDemo() });
  assert.equal(embrulhado.status, 200);
  assert.deepEqual(embrulhado.dados.relatorio.ajustes, direto.dados.relatorio.ajustes);
});

test("POST inválido vira 400 e rota desconhecida 404", async () => {
  const invalido = await chamar("/api/sincronizar", "POST", { canais: [], itens: [] });
  assert.equal(invalido.status, 400);
  assert.equal(invalido.dados.ok, false);
  const naoExiste = await chamar("/api/nada");
  assert.equal(naoExiste.status, 404);
  const metodoErrado = await chamar("/api/sincronizar", "GET");
  assert.equal(metodoErrado.status, 405);
});

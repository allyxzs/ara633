// cli.test.ts — comandos via processo filho, como o usuário roda.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIN = join(RAIZ, "bin", "ara633");

function rodar(...args: string[]): string {
  return execFileSync(BIN, args, { cwd: RAIZ, encoding: "utf8" });
}

test("--version e help", () => {
  assert.match(rodar("--version"), /^ara633 1\.0\.0\n$/);
  const ajuda = rodar("help");
  assert.match(ajuda, /Ponte de Estoque/);
  assert.match(ajuda, /sincronizar exemplo\/estoque-exemplo\.json/);
});

test("demo e demo --json", () => {
  const texto = rodar("demo");
  assert.match(texto, /RISCO DE OVERSELL/);
  assert.match(texto, /Ajustes: 8 \(7 reduções, 1 aumento\(s\)\)/);
  const json = JSON.parse(rodar("demo", "--json"));
  assert.equal(json.ok, true);
  assert.equal(json.relatorio.estatisticas.unidadesAlvo, 120);
});

test("sincronizar e conferir no arquivo de exemplo", () => {
  const a = rodar("sincronizar", "exemplo/estoque-exemplo.json");
  assert.match(a, /conferência de exemplo\/estoque-exemplo\.json/);
  assert.match(a, /MOCH-003 · Loja física: 3 → 0/);
  const b = rodar("conferir", "exemplo/estoque-exemplo.json", "--json");
  assert.equal(JSON.parse(b).relatorio.ajustes.length, 8);
});

test("grafico imprime SVG determinístico", () => {
  const a = rodar("grafico");
  assert.equal(a, rodar("grafico"));
  assert.match(a, /^<svg /);
});

test("erros: arquivo ausente e comando desconhecido", () => {
  const ausente = spawnSync(BIN, ["sincronizar", "nao-existe.json"], {
    cwd: RAIZ, encoding: "utf8",
  });
  assert.equal(ausente.status, 1);
  assert.match(ausente.stderr, /não consegui ler JSON/);
  const desconhecido = spawnSync(BIN, ["voar"], { cwd: RAIZ, encoding: "utf8" });
  assert.equal(desconhecido.status, 2);
  const semArquivo = spawnSync(BIN, ["sincronizar"], { cwd: RAIZ, encoding: "utf8" });
  assert.equal(semArquivo.status, 2);
});

// demo.test.ts — demo e gráfico determinísticos, valores conferidos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { executarDemo, relatorioDemo } from "../src/demo.ts";
import { gerarGrafico } from "../src/grafico.ts";

test("demo: placar conferido à mão", () => {
  const demo = executarDemo();
  assert.equal(demo.dataReferencia, "2026-12-15");
  assert.deepEqual(demo.estatisticas, {
    skus: 6, ok: 1, divergentes: 2, riscoOversell: 1, esgotados: 1, naReserva: 1,
    unidadesFisicas: 193, unidadesReservadas: 42,
    unidadesAnunciadas: 131, unidadesAlvo: 120,
    ajustes: 8, reducoes: 7, aumentos: 1,
  });
  assert.deepEqual(
    demo.ajustes.map((a) => `${a.prioridade}:${a.sku}/${a.canal}:${a.de}->${a.para}`),
    [
      "1:MOCH-003/loja:3->0",
      "1:MOCH-003/site:4->0",
      "1:MOCH-003/marketplace:4->0",
      "2:GAR-004/loja:1->0",
      "2:GAR-004/site:2->0",
      "2:TEN-002/site:5->3",
      "2:TEN-002/marketplace:2->0",
      "3:MEI-006/loja:25->32",
    ],
  );
});

test("demo é determinística e não vaza a credencial fictícia", () => {
  assert.equal(relatorioDemo(executarDemo()), relatorioDemo(executarDemo()));
  const texto = relatorioDemo(executarDemo());
  assert.match(texto, /••••9876/);
  assert.doesNotMatch(texto, /segredo-ficticio/);
});

test("gráfico é determinístico byte a byte e traz os SKUs", () => {
  const a = gerarGrafico();
  assert.equal(a, gerarGrafico());
  for (const sku of ["CAM-001", "TEN-002", "MOCH-003", "GAR-004", "BON-005", "MEI-006"]) {
    assert.match(a, new RegExp(sku));
  }
  assert.doesNotMatch(a, /https?:\/\/(?!www\.w3\.org)/);
});

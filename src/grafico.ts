// grafico.ts — SVG determinístico gerado pelo próprio código a
// partir da demo: por SKU, físico × anunciado × alvo (etiquetas de
// prateleira). Byte a byte igual a cada geração.

import { executarDemo } from "./demo.ts";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const SERIES: Array<{ rotulo: string; cor: string; valor: (s: ReturnType<typeof executarDemo>["skus"][number]) => number }> = [
  { rotulo: "físico", cor: "#8a6d3b", valor: (s) => s.fisico },
  { rotulo: "anunciado", cor: "#b3542e", valor: (s) => s.anunciadoTotal },
  { rotulo: "alvo", cor: "#3f6d4e", valor: (s) => s.alvoTotal },
];

export function gerarGrafico(): string {
  const demo = executarDemo();
  const max = Math.max(...demo.skus.flatMap((s) => SERIES.map((x) => x.valor(s))), 1);
  const L = 820;
  const x0 = 150;
  const larguraMax = 540;
  const alturaSku = 64;
  const topo = 118;
  const H = topo + demo.skus.length * alturaSku + 58;
  const partes: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" viewBox="0 0 ${L} ${H}" role="img">`,
    `<rect width="${L}" height="${H}" fill="#efe7d6"/>`,
    `<text x="32" y="40" font-family="Georgia, serif" font-size="24" fill="#33302a">ARA 633 · Ponte de Estoque — conferência da demonstração</text>`,
    `<text x="32" y="64" font-family="monospace" font-size="13" fill="#6b6353">${demo.dataReferencia} · ${demo.estatisticas.skus} SKUs fictícios · ${demo.estatisticas.ajustes} ajustes no plano · offline</text>`,
  ];
  SERIES.forEach((serie, i) => {
    const x = 32 + i * 150;
    partes.push(
      `<rect x="${x}" y="80" width="18" height="12" fill="${serie.cor}"/>`,
      `<text x="${x + 24}" y="91" font-family="monospace" font-size="13" fill="#33302a">${esc(serie.rotulo)}</text>`,
    );
  });
  demo.skus.forEach((sku, i) => {
    const y = topo + i * alturaSku;
    partes.push(
      `<text x="${x0 - 12}" y="${y + 22}" text-anchor="end" font-family="monospace" font-size="13" fill="#33302a">${esc(sku.sku)}</text>`,
      `<line x1="32" y1="${y + 50}" x2="${L - 32}" y2="${y + 50}" stroke="#c9bda0" stroke-width="3"/>`,
    );
    SERIES.forEach((serie, j) => {
      const valor = serie.valor(sku);
      const w = Math.round((valor / max) * larguraMax);
      const by = y + j * 16;
      partes.push(
        `<rect x="${x0}" y="${by}" width="${Math.max(w, valor > 0 ? 2 : 0)}" height="12" fill="${serie.cor}"/>`,
        `<text x="${x0 + Math.max(w, 0) + 8}" y="${by + 11}" font-family="monospace" font-size="12" fill="#33302a">${valor}</text>`,
      );
    });
  });
  partes.push(
    `<text x="32" y="${H - 24}" font-family="monospace" font-size="13" fill="#6b6353">alvo = físico − reservas − reserva de segurança, rateado entre loja, site e marketplace</text>`,
    "</svg>",
  );
  return partes.join("\n") + "\n";
}

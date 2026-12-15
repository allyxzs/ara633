// pagina.ts — UI-objeto do ARA 633: corredor de almoxarifado.
// Três vãos de porta-paletes (um por canal: loja, site, marketplace)
// com montantes de aço, longarinas laranja e caixas de papelão
// etiquetadas por SKU; ao lado, a prancheta com a ficha de contagem
// e o plano de ajustes. Sem CDN, sem fonte externa, sem gradiente.

import { ROTULO_STATUS } from "./estoque.ts";
import type { Relatorio } from "./estoque.ts";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const COR_STATUS: Record<string, string> = {
  ok: "#3f6d4e",
  divergente: "#b07d2b",
  "risco-oversell": "#a31621",
  esgotado: "#5a5648",
  "na-reserva": "#8a5a2b",
};

export function paginaHtml(demo: Relatorio, entradaExemploJson: string): string {
  const vaos = demo.canais
    .map((canal) => {
      const caixas = demo.skus
        .map((sku) => {
          const c = sku.canais.find((x) => x.canal === canal.id)!;
          const carimbo =
            c.divergencia === 0 ? "confere" : c.divergencia > 0 ? `−${c.divergencia}` : `+${-c.divergencia}`;
          return `<button type="button" class="caixa" data-sku="${esc(sku.sku)}" data-canal="${esc(canal.id)}"
            data-detalhe="${esc(`${sku.sku} · ${sku.nome} — ${canal.rotulo}: anunciado ${c.anunciado}, alvo ${c.alvo} (cota ${c.cota} − reserva do canal ${c.reservaCanal}), reservado neste canal ${c.reservado}. SKU: físico ${sku.fisico}, reservas ${sku.reservadoTotal}, segurança ${sku.reservaSeguranca} — ${ROTULO_STATUS[sku.status]}.`)}">
            <span class="fita"></span>
            <span class="etiqueta"><b>${esc(sku.sku)}</b><small>${esc(sku.nome)}</small>
            <span class="saldo">${c.anunciado} → ${c.alvo}</span></span>
            <span class="carimbo" style="color:${COR_STATUS[sku.status]};border-color:${COR_STATUS[sku.status]}">${esc(carimbo)}</span>
          </button>`;
        })
        .join("\n");
      const integracao = demo.integracoes.find((i) => i.canal === canal.id)!;
      return `<section class="vao" aria-label="Prateleira do canal ${esc(canal.rotulo)}">
        <div class="placa-vao">${esc(canal.rotulo.toUpperCase())}<small>${canal.participacao}% do distribuível</small></div>
        <div class="prateleira">${caixas}</div>
        <div class="longarina"></div>
        <p class="integracao">${integracao.declarada ? `integração declarada · credencial ${esc(integracao.credencialMascarada ?? "—")} · sem conexão` : "sem integração declarada · só arquivo local"}</p>
      </section>`;
    })
    .join("\n");

  const ficha = demo.ajustes
    .map(
      (a) =>
        `<li><label><input type="checkbox"> <b>${a.ordem}.</b> [P${a.prioridade}] ${esc(a.sku)} · ${esc(a.rotuloCanal)}: ${a.de} → ${a.para} <small>${esc(a.motivo)}</small></label></li>`,
    )
    .join("\n");

  const e = demo.estatisticas;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARA 633 · Ponte de Estoque — corredor do almoxarifado</title>
<style>
  * { box-sizing: border-box; }
  body { margin:0; font-family: Georgia, "Times New Roman", serif; color:#33302a;
    background:#cfc4a8; }
  .parede { background:#ddd2b8; border-bottom:6px solid #a99a76; padding:18px 20px 10px; }
  .placa { max-width:1180px; margin:0 auto; background:#f4edd8; border:3px solid #6b5d3f;
    box-shadow:0 4px 0 #8a7a54; padding:12px 20px; text-align:center; position:relative; }
  .placa:before,.placa:after { content:""; position:absolute; top:-22px; width:4px; height:22px; background:#6b5d3f; }
  .placa:before{left:60px}.placa:after{right:60px}
  h1 { margin:2px 0; font-size:30px; letter-spacing:.5px; }
  .slogan { margin:2px 0 4px; font-style:italic; color:#6b5d3f; }
  .placar { font-family:ui-monospace, Menlo, Consolas, monospace; font-size:13px; }
  .corredor { max-width:1180px; margin:0 auto; padding:22px 16px 8px;
    display:grid; grid-template-columns:1fr 1fr 1fr 320px; gap:18px; align-items:start; }
  .vao { background:#b9ac8c; border-left:10px solid #46617a; border-right:10px solid #46617a;
    padding:0 8px 10px; box-shadow:inset 0 0 0 2px #8f8262; }
  .placa-vao { background:#f7f1de; border:2px solid #6b5d3f; margin:10px 4px 12px; padding:6px;
    text-align:center; font-weight:bold; letter-spacing:1px; }
  .placa-vao small { display:block; font-weight:normal; letter-spacing:0; color:#6b5d3f; font-size:12px; }
  .prateleira { display:grid; gap:10px; }
  .caixa { position:relative; text-align:left; cursor:pointer; width:100%;
    background:#c69a63; border:2px solid #8a6535; padding:14px 10px 10px; font:inherit;
    box-shadow:inset 0 -14px 0 rgba(122,84,40,.35); }
  .caixa:hover,.caixa:focus-visible { outline:3px solid #a31621; outline-offset:1px; }
  .caixa .fita { position:absolute; top:0; left:50%; transform:translateX(-50%);
    width:44px; height:14px; background:rgba(240,230,200,.75); border-left:1px dashed #8a6535; border-right:1px dashed #8a6535; }
  .etiqueta { display:block; background:#fdfaf0; border:1px solid #b3a888; padding:6px 8px;
    font-family:ui-monospace, Menlo, Consolas, monospace; }
  .etiqueta b { font-size:15px; } .etiqueta small { display:block; color:#6b6353; }
  .saldo { display:block; font-size:18px; margin-top:2px; }
  .carimbo { position:absolute; right:8px; bottom:8px; transform:rotate(-8deg);
    border:2px solid; padding:1px 6px; font-family:ui-monospace,monospace; font-weight:bold;
    background:rgba(253,250,240,.8); text-transform:uppercase; font-size:12px; }
  .longarina { height:14px; background:#c95f24; border:2px solid #8f3f12; margin-top:12px; }
  .integracao { font-family:ui-monospace,monospace; font-size:11px; color:#4d4636; margin:8px 2px 0; }
  .prancheta { background:#8a6535; padding:26px 10px 12px; position:relative; box-shadow:0 6px 14px rgba(60,50,30,.35); }
  .prancheta:before { content:""; position:absolute; top:6px; left:50%; transform:translateX(-50%);
    width:90px; height:18px; background:#9aa0a4; border:2px solid #5f666b; border-radius:4px; }
  .ficha { background:#fdfaf0; padding:14px 14px 10px;
    background-image:repeating-linear-gradient(transparent, transparent 25px, #d9e2ea 26px); }
  .ficha h2 { margin:0 0 4px; font-size:18px; } .ficha p { font-size:13px; }
  .ficha ol { list-style:none; margin:8px 0; padding:0; font-size:13px; line-height:26px; }
  .ficha small { color:#6b6353; display:block; line-height:1.25; margin-left:24px; }
  #detalhe { border:2px dashed #a31621; padding:8px; font-size:13px; background:#fff; min-height:56px; }
  .piso { height:54px; margin-top:18px; border-top:6px solid #8f8262;
    background:repeating-linear-gradient(90deg,#b7ab8d 0 90px,#a99a76 90px 96px); position:relative; }
  .piso:before { content:""; position:absolute; left:0; right:0; top:20px; height:8px;
    background:repeating-linear-gradient(90deg,#d8b93a 0 34px,#33302a 34px 68px); }
  .bancada { max-width:1180px; margin:0 auto; padding:16px; }
  textarea { width:100%; min-height:150px; font-family:ui-monospace,monospace; font-size:12px;
    background:#fdfaf0; border:2px solid #6b5d3f; padding:10px; }
  button.acao { background:#46617a; color:#fdfaf0; border:2px solid #2c4256; padding:9px 18px;
    font:inherit; cursor:pointer; margin-top:8px; }
  pre { background:#33302a; color:#efe7d6; padding:12px; overflow:auto; font-size:12px; }
  @media (max-width: 980px){ .corredor{grid-template-columns:1fr 1fr;} }
  @media (max-width: 620px){ .corredor{grid-template-columns:1fr;} }
</style>
</head>
<body>
<header class="parede"><div class="placa">
  <h1>ARA 633 · Ponte de Estoque</h1>
  <p class="slogan">Três prateleiras, um saldo só: loja, site e marketplace conferindo a mesma caixa.</p>
  <p class="placar">conferência de ${esc(demo.dataReferencia)} (demo, SKUs fictícios) · ${e.skus} SKUs · ${e.ajustes} ajustes (${e.reducoes} reduções, ${e.aumentos} aumentos) · risco de oversell: ${e.riscoOversell} · só 127.0.0.1:6330</p>
</div></header>
<main class="corredor">
${vaos}
<aside class="prancheta" aria-label="Prancheta com a ficha de contagem">
  <div class="ficha">
    <h2>Ficha de contagem</h2>
    <p>Plano de ajustes na ordem de execução — reduções de risco primeiro. Clique numa caixa para ver a conta dela aqui.</p>
    <p id="detalhe">Nenhuma caixa selecionada ainda. A etiqueta mostra <b>anunciado → alvo</b>; o carimbo é o ajuste daquela prateleira.</p>
    <ol id="plano">${ficha}</ol>
  </div>
</aside>
</main>
<div class="piso" aria-hidden="true"></div>
<section class="bancada">
  <h2>Bancada de conferência</h2>
  <p>Cole o JSON do seu estoque (mesmo formato de <code>exemplo/estoque-exemplo.json</code>) e confira aqui mesmo — o cálculo roda nesta máquina, nada é enviado para fora e nenhuma integração é conectada.</p>
  <textarea id="entrada" aria-label="JSON do estoque">${esc(entradaExemploJson)}</textarea>
  <br><button type="button" class="acao" id="conferir">Conferir e montar o plano</button>
  <pre id="saida" aria-live="polite">O resultado da conferência aparece aqui.</pre>
</section>
<script>
  var detalhe = document.getElementById("detalhe");
  document.querySelectorAll(".caixa").forEach(function (caixa) {
    caixa.addEventListener("click", function () { detalhe.textContent = caixa.dataset.detalhe; });
  });
  document.getElementById("conferir").addEventListener("click", function () {
    var saida = document.getElementById("saida");
    var corpo;
    try { corpo = JSON.parse(document.getElementById("entrada").value); }
    catch (erro) { saida.textContent = "JSON inválido: " + erro.message; return; }
    fetch("/api/sincronizar", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, dados: d }; }); })
      .then(function (r) {
        if (!r.dados.ok) { saida.textContent = "Erro " + r.status + ": " + r.dados.erro; return; }
        var rel = r.dados.relatorio;
        var linhas = rel.skus.map(function (s) {
          return s.sku + "  físico " + s.fisico + " · anunciado " + s.anunciadoTotal +
            " → alvo " + s.alvoTotal + "  [" + s.status + "]";
        });
        linhas.push("", "Plano (" + rel.ajustes.length + " ajustes):");
        rel.ajustes.forEach(function (a) {
          linhas.push(a.ordem + ". [P" + a.prioridade + "] " + a.sku + " · " + a.rotuloCanal +
            ": " + a.de + " → " + a.para);
        });
        saida.textContent = linhas.join("\\n");
      })
      .catch(function (erro) { saida.textContent = "Falha local: " + erro.message; });
  });
</script>
</body>
</html>
`;
}

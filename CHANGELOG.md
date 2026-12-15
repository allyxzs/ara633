# Changelog

## 1.0.0 — 2026-12-15

- Lançamento do ARA 633 Ponte de Estoque: estoque sincronizado
  entre loja física, site e marketplace a partir de JSON local, em
  TypeScript (Node 22+, só stdlib, zero dependências).
- Núcleo de conferência: distribuível = físico − reservas − reserva
  de segurança do SKU, rateio por participação dos canais (maior
  resto, desempate pela ordem), alvo por canal descontando a
  reserva de segurança do canal, divergência com sinal por
  SKU/canal e status OK / divergente / risco de oversell (reservas
  acima do físico ou exposição acima do disponível) / esgotado /
  na reserva de segurança.
- Plano de ajustes determinístico em prioridades: P1 reduções em
  SKU com oversell, P2 demais reduções, P3 aumentos, com de → para,
  delta e motivo de cada ajuste.
- Integração externa só declarada pelo usuário no JSON e nunca
  conectada nem fingida: descrita no relatório com credencial
  mascarada (••••1234); URL com credencial embutida ou http externo
  recusada na validação.
- Interface-objeto: corredor de almoxarifado com três vãos de
  porta-paletes (um por canal), caixas de papelão etiquetadas por
  SKU com carimbo do ajuste, prancheta com a ficha de contagem do
  plano e bancada de conferência de JSON. Servidor só em
  `127.0.0.1:6330`, com API JSON (`/api/health`, `/api/demo`,
  `POST /api/sincronizar`).
- CLI com `demo` determinística offline (SKUs fictícios, data fixa
  2026-12-15), `sincronizar`/`conferir` sobre arquivo JSON,
  `grafico`, `serve`, `--version` e `help`.

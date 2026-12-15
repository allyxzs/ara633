# ARA 633 · Ponte de Estoque

![Demonstração do ARA 633: a ficha de contagem ticando os ajustes e os saldos da MOCH-003 descendo até o alvo](assets/demo.gif)

<img src="assets/logo.svg" width="96" alt="Logo do ARA 633: três vãos de prateleira de almoxarifado com caixas etiquetadas">

> **Três prateleiras, um saldo só: loja, site e marketplace conferindo a mesma caixa.**

Estoque sincronizado entre **loja física, site e marketplace** a partir
de um **JSON local**. O 633 confere o saldo físico contado contra o
que cada canal anuncia e reserva, detecta **divergências** entre
canais e **risco de oversell** (vendas/reservas acima do saldo
físico), aplica a **reserva de segurança** configurável por SKU e
por canal e monta o **plano de ajustes determinístico**: o que
corrigir em cada canal, em que ordem. Você aplica o plano
manualmente, canal a canal — o 633 não finge conexão com nenhum
sistema externo.

É uma ferramenta local determinística, em TypeScript no Node 22+,
só com a biblioteca padrão e **zero dependências** — sem conta, sem
rede, sem telemetria. Servidor só em `127.0.0.1:6330`.

## O que ele faz

- **Conferência por SKU e por canal**: para cada item, compara o
  anunciado de cada canal com o alvo calculado e mostra a
  divergência com sinal (positivo: anuncia demais; negativo:
  anuncia de menos e represa venda).
- **A conta, sem mágica**:
  `distribuível = físico − reservas de todos os canais − reserva de segurança do SKU`;
  a cota de cada canal é o rateio do distribuível pela
  **participação** declarada (as participações somam 100%, rateio
  por maior resto com desempate pela ordem dos canais); o
  **alvo** do canal é a cota menos a **reserva de segurança do
  canal**. SKU sem reserva própria usa a `reservaSegurancaPadrao`
  do arquivo.
- **Status por SKU**: `OK`, `DIVERGENTE`, `RISCO DE OVERSELL`
  (reservas acima do físico **ou** soma dos anúncios acima do
  disponível real), `ESGOTADO` (disponível ≤ 0) e
  `NA RESERVA DE SEGURANÇA` (disponível dentro da reserva).
- **Plano de ajustes determinístico**, sempre na mesma ordem:
  **P1** reduz quem anuncia demais em SKU com oversell, **P2** as
  demais reduções, **P3** os aumentos; dentro da prioridade, por
  SKU e pela ordem dos canais. Cada ajuste traz de → para, delta e
  o motivo.
- **Integrações só declaradas, nunca fingidas**: URL/credencial de
  um canal só entram se você declarar no JSON — e mesmo assim
  **nenhuma conexão é feita**. A integração é só descrita no
  relatório, com a credencial mascarada (`••••9876`). URL com
  credencial embutida ou `http://` externo é recusada na validação.
- **Validação honesta do arquivo**: participações que não somam
  100%, SKU repetido, canal desconhecido e quantidades negativas
  ou fracionárias viram erro claro, não chute.

## A demonstração (offline, valores reais)

A demo lê [`exemplo/estoque-exemplo.json`](exemplo/estoque-exemplo.json)
— 6 SKUs fictícios, data de referência fixa **2026-12-15**, canais
loja 40% / site 35% / marketplace 25% — e roda a mesma
sincronização do comando principal:

```console
$ ./bin/ara633 demo
ARA 633 · Ponte de Estoque — demonstração (offline, SKUs fictícios)
Três prateleiras, um saldo só: loja, site e marketplace conferindo a mesma caixa.

Data de referência: 2026-12-15 · canais: Loja física 40% · Site 35% · Marketplace 25%

Conferência por SKU (físico − reservas − segurança = distribuível, rateado):
  BON-005   Boné aba reta            físico   5 · reservas 5 · segurança 1 · distribuível 0 · anunciado 0 → alvo 0  [ESGOTADO]
      Loja física  anunciado   0 · alvo   0 (cota 0 − reserva do canal 0) · divergência 0
      Site         anunciado   0 · alvo   0 (cota 0 − reserva do canal 1) · divergência 0
      Marketplace  anunciado   0 · alvo   0 (cota 0 − reserva do canal 2) · divergência 0
  CAM-001   Camiseta básica P        físico  50 · reservas 6 · segurança 5 · distribuível 39 · anunciado 36 → alvo 36  [OK]
      Loja física  anunciado  15 · alvo  15 (cota 15 − reserva do canal 0) · divergência 0
      Site         anunciado  13 · alvo  13 (cota 14 − reserva do canal 1) · divergência 0
      Marketplace  anunciado   8 · alvo   8 (cota 10 − reserva do canal 2) · divergência 0
  GAR-004   Garrafa térmica 750ml    físico  10 · reservas 4 · segurança 6 · distribuível 0 · anunciado 3 → alvo 0  [NA RESERVA DE SEGURANÇA]
      Loja física  anunciado   1 · alvo   0 (cota 0 − reserva do canal 0) · divergência +1
      Site         anunciado   2 · alvo   0 (cota 0 − reserva do canal 1) · divergência +2
      Marketplace  anunciado   0 · alvo   0 (cota 0 − reserva do canal 2) · divergência 0
  MEI-006   Meia cano alto (par)     físico 100 · reservas 10 · segurança 10 · distribuível 80 · anunciado 70 → alvo 77  [DIVERGENTE]
      Loja física  anunciado  25 · alvo  32 (cota 32 − reserva do canal 0) · divergência -7
      Site         anunciado  27 · alvo  27 (cota 28 − reserva do canal 1) · divergência 0
      Marketplace  anunciado  18 · alvo  18 (cota 20 − reserva do canal 2) · divergência 0
  MOCH-003  Mochila urbana 20L       físico   8 · reservas 10 · segurança 2 · distribuível 0 · anunciado 11 → alvo 0  [RISCO DE OVERSELL]
      Loja física  anunciado   3 · alvo   0 (cota 0 − reserva do canal 0) · divergência +3
      Site         anunciado   4 · alvo   0 (cota 0 − reserva do canal 1) · divergência +4
      Marketplace  anunciado   4 · alvo   0 (cota 0 − reserva do canal 2) · divergência +4
      ⚠ reservas passam do físico em 2 unidade(s) — oversell já contratado
      ⚠ soma dos anúncios passa do disponível real em 11 unidade(s)
  TEN-002   Tênis de corrida 40      físico  20 · reservas 7 · segurança 3 · distribuível 10 · anunciado 11 → alvo 7  [DIVERGENTE]
      Loja física  anunciado   4 · alvo   4 (cota 4 − reserva do canal 0) · divergência 0
      Site         anunciado   5 · alvo   3 (cota 4 − reserva do canal 1) · divergência +2
      Marketplace  anunciado   2 · alvo   0 (cota 2 − reserva do canal 2) · divergência +2

Plano de ajustes (nesta ordem — reduções de risco primeiro):
   1. [P1] MOCH-003 · Loja física: 3 → 0 (-3) — anuncia 3 acima do alvo em SKU com risco de oversell
   2. [P1] MOCH-003 · Site: 4 → 0 (-4) — anuncia 4 acima do alvo em SKU com risco de oversell
   3. [P1] MOCH-003 · Marketplace: 4 → 0 (-4) — anuncia 4 acima do alvo em SKU com risco de oversell
   4. [P2] GAR-004 · Loja física: 1 → 0 (-1) — anuncia 1 acima do alvo (físico − reservas − segurança, rateado)
   5. [P2] GAR-004 · Site: 2 → 0 (-2) — anuncia 2 acima do alvo (físico − reservas − segurança, rateado)
   6. [P2] TEN-002 · Site: 5 → 3 (-2) — anuncia 2 acima do alvo (físico − reservas − segurança, rateado)
   7. [P2] TEN-002 · Marketplace: 2 → 0 (-2) — anuncia 2 acima do alvo (físico − reservas − segurança, rateado)
   8. [P3] MEI-006 · Loja física: 25 → 32 (+7) — anuncia 7 abaixo do alvo — venda represada neste canal

Integrações (declaradas no arquivo; nenhuma conexão é feita):
  Loja física  sem URL declarada — não declarada — só arquivo local, sem integração
  Site         https://exemplo.invalid/estoque · credencial ••••9876 — declarada pelo usuário — nenhuma conexão feita (plano é local; aplicar é manual)
  Marketplace  sem URL declarada — não declarada — só arquivo local, sem integração

SKUs: 6 · ok 1 · divergentes 2 · risco de oversell 1 · esgotados 1 · na reserva 1
Unidades: físico 193 · reservadas 42 · anunciadas 131 → alvo 120
Ajustes: 8 (7 reduções, 1 aumento(s)) — aplicar é manual, canal a canal.
```

## A interface: corredor do almoxarifado

![Print do ARA 633: três vãos de porta-paletes (loja, site, marketplace) com caixas etiquetadas por SKU e a prancheta da ficha de contagem](assets/print.png)

`./bin/ara633 serve` abre o **corredor do almoxarifado** em
`http://127.0.0.1:6330/`: três vãos de porta-paletes — montantes de
aço, longarinas laranja — um por canal, com **caixas de papelão
etiquetadas** por SKU mostrando `anunciado → alvo` e o carimbo do
ajuste daquela prateleira. Ao lado, a **prancheta com a ficha de
contagem**: o plano de ajustes na ordem de execução, com caixinhas
para ticar conforme você aplica. Clicar numa caixa mostra a conta
dela na ficha. Embaixo, a **bancada de conferência** aceita o JSON
do seu estoque colado e recalcula na hora, nesta máquina.

![Gráfico do ARA 633: por SKU, físico × anunciado × alvo na demonstração](assets/grafico.svg)

O gráfico acima é gerado pelo próprio código (`./bin/ara633 grafico`),
determinístico byte a byte — o `make check` faz o diff.

## Como rodar

Requer Node 22+ (type stripping nativo). Sem instalar nada:

```console
./bin/ara633 demo                                    # demonstração offline
./bin/ara633 demo --json                             # a mesma demo em JSON
./bin/ara633 sincronizar exemplo/estoque-exemplo.json
./bin/ara633 conferir meu-estoque.json               # alias de sincronizar
./bin/ara633 sincronizar meu-estoque.json --json     # relatório em JSON
./bin/ara633 grafico                                 # imprime o SVG do gráfico
./bin/ara633 serve                                   # http://127.0.0.1:6330/
./bin/ara633 --version
./bin/ara633 help
```

### Formato do arquivo de estoque

```json
{
  "dataReferencia": "2026-12-15",
  "reservaSegurancaPadrao": 3,
  "canais": [
    { "id": "loja", "rotulo": "Loja física", "participacao": 40, "reservaSeguranca": 0 },
    { "id": "site", "rotulo": "Site", "participacao": 35, "reservaSeguranca": 1,
      "integracao": { "url": "https://exemplo.invalid/estoque", "credencial": "segredo-ficticio-9876" } },
    { "id": "marketplace", "rotulo": "Marketplace", "participacao": 25, "reservaSeguranca": 2 }
  ],
  "itens": [
    { "sku": "CAM-001", "nome": "Camiseta básica P", "fisico": 50, "reservaSeguranca": 5,
      "canais": {
        "loja": { "anunciado": 15, "reservado": 2 },
        "site": { "anunciado": 13, "reservado": 3 },
        "marketplace": { "anunciado": 8, "reservado": 1 }
      } }
  ]
}
```

- `fisico` é o saldo contado na prateleira; `anunciado` é o que o
  canal mostra para venda; `reservado` são pedidos/reservas já
  comprometidos naquele canal. Canal ausente num item conta como
  anunciado/reservado zero.
- `participacao` é a fatia do distribuível que cada canal pode
  anunciar (some 100%). `reservaSeguranca` existe em três níveis:
  padrão do arquivo, por SKU e por canal.

## API JSON (só 127.0.0.1:6330)

| Rota | O que faz |
| --- | --- |
| `GET /` | corredor do almoxarifado (UI) |
| `GET /api/health` | `{"ok":true,"agente":"ara633","porta":6330,...}` |
| `GET /api/demo` | relatório completo da demonstração |
| `POST /api/sincronizar` | corpo = o JSON do estoque (ou `{"estoque": ...}`); devolve `{"ok":true,"relatorio":...}` |

Erro de validação vira `400` com `{"ok":false,"erro":"..."}`; rota
desconhecida, `404`; método errado, `405`. Credenciais nunca voltam
sem máscara, em nenhuma rota.

## Testes

```console
make check   # testes + gráfico com diff + demo + comando principal no exemplo
make test    # só a suíte (node --test tests/*.test.ts)
```

A suíte cobre o núcleo (rateio por maior resto, divergência,
oversell por reservas e por exposição, reserva de segurança por
SKU/canal/padrão, status, plano ordenado por prioridade, validação
e máscaras), demo e gráfico determinísticos com o placar conferido
à mão, o servidor (health/demo/POST/página sem CDN nem segredo) e a
CLI de ponta a ponta.

## Privacidade

Tudo roda nesta máquina: o arquivo de estoque é lido localmente, o
servidor escuta só em `127.0.0.1:6330`, não há CDN, fonte externa,
telemetria nem chamada de rede. Integração com loja/site/marketplace
só existe como **declaração sua no JSON** — o 633 descreve, mascara
a credencial e não conecta; quem aplica o plano nos canais é você.
Não cole credencial real em arquivo que você compartilha: a máscara
protege a saída do 633, não o arquivo em si.

## Licença

MIT — Copyright (c) 2026 allyxzs. Veja [LICENSE](LICENSE).

---

Família ARA 6xx · Automação & Integrações — agentes locais e
privados que preparam o trabalho e deixam a decisão (e o clique
final) com você.

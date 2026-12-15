// main.ts — CLI do ARA 633 Ponte de Estoque.
//
//   bin/ara633 demo [--json]
//   bin/ara633 sincronizar <estoque.json> [--json]   (alias: conferir)
//   bin/ara633 grafico [arquivo.svg]
//   bin/ara633 serve [--porta 6330]
//   bin/ara633 --version | help
//
// Tudo local: lê JSON da máquina, imprime o plano. Integração externa
// só é descrita se declarada no arquivo — nunca conectada, e a
// credencial sai sempre mascarada (••••1234).

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { executarDemo, relatorioDemo, relatorioTexto } from "./demo.ts";
import { gerarGrafico } from "./grafico.ts";
import { servir, PORTA_PADRAO, VERSAO } from "./servidor.ts";
import { sincronizar, ErroEstoque } from "./estoque.ts";

export { VERSAO };

const AJUDA = `ARA 633 · Ponte de Estoque ${VERSAO}
Três prateleiras, um saldo só: loja, site e marketplace conferindo a mesma caixa.

Estoque sincronizado entre loja física, site e marketplace a partir
de um JSON local: o 633 confere o saldo físico contado contra o que
cada canal anuncia e reserva, detecta divergências e risco de
oversell, aplica a reserva de segurança (por SKU e por canal) e
monta o plano de ajustes determinístico — o que corrigir em cada
canal, em que ordem. Aplicar o plano é manual, canal a canal.

Uso:
  ./bin/ara633 demo                        demonstração offline (SKUs fictícios)
  ./bin/ara633 demo --json                 a mesma demo em JSON
  ./bin/ara633 sincronizar exemplo/estoque-exemplo.json
  ./bin/ara633 conferir <estoque.json>     alias de sincronizar
  ./bin/ara633 sincronizar <estoque.json> --json
  ./bin/ara633 grafico                     imprime assets/grafico.svg
  ./bin/ara633 grafico arq.svg             grava o gráfico em arq.svg
  ./bin/ara633 serve                       almoxarifado web em http://127.0.0.1:${PORTA_PADRAO}/
  ./bin/ara633 --version                   versão
  ./bin/ara633 help                        esta ajuda

A conta, por SKU:
  distribuível = físico − reservas de todos os canais − reserva de
  segurança do SKU (ou a padrão do arquivo); a cota de cada canal é
  o rateio do distribuível pela participação declarada (soma 100%),
  e o alvo do canal é a cota menos a reserva de segurança do canal.

Integrações: URL/credencial só entram se você declarar no JSON, e
mesmo assim nenhuma conexão é feita nem fingida — a integração é só
descrita no relatório, com a credencial mascarada (••••1234).
`;

function opcao(args: string[], nome: string): string | undefined {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
}

export function executar(argv: string[]): number {
  const [comando, ...args] = argv;
  try {
    switch (comando) {
      case undefined:
      case "help":
      case "--help":
      case "-h":
        console.log(AJUDA);
        return 0;
      case "--version":
      case "-v":
      case "version":
        console.log(`ara633 ${VERSAO}`);
        return 0;
      case "demo": {
        const demo = executarDemo();
        if (args.includes("--json")) {
          console.log(JSON.stringify({ ok: true, relatorio: demo }, null, 2));
        } else {
          process.stdout.write(relatorioDemo(demo));
        }
        return 0;
      }
      case "sincronizar":
      case "conferir": {
        const arquivo = args.find((a) => !a.startsWith("--"));
        if (!arquivo) {
          console.error("uso: ./bin/ara633 sincronizar <estoque.json> [--json]");
          return 2;
        }
        let bruto: unknown;
        try {
          bruto = JSON.parse(readFileSync(arquivo, "utf8"));
        } catch (erro) {
          throw new ErroEstoque(
            `não consegui ler JSON de ${arquivo}: ${(erro as Error).message}`,
          );
        }
        const relatorio = sincronizar(bruto);
        if (args.includes("--json")) {
          console.log(JSON.stringify({ ok: true, relatorio }, null, 2));
        } else {
          process.stdout.write(
            relatorioTexto(relatorio, `ARA 633 · Ponte de Estoque — conferência de ${arquivo}`),
          );
        }
        return 0;
      }
      case "grafico": {
        const destino = args.find((a) => !a.startsWith("--"));
        const svg = gerarGrafico();
        if (destino) {
          writeFileSync(destino, svg);
          console.log(`gráfico gravado em ${destino}`);
        } else {
          process.stdout.write(svg);
        }
        return 0;
      }
      case "serve": {
        const portaTexto = opcao(args, "--porta");
        const porta = portaTexto === undefined ? PORTA_PADRAO : Number(portaTexto);
        if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
          console.error(`porta inválida: ${portaTexto}`);
          return 2;
        }
        servir(porta);
        return 0;
      }
      default:
        console.error(`comando desconhecido: ${comando}\n`);
        console.log(AJUDA);
        return 2;
    }
  } catch (erro) {
    if (erro instanceof ErroEstoque) {
      console.error(`erro: ${erro.message}`);
      return 1;
    }
    throw erro;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = executar(process.argv.slice(2));
}

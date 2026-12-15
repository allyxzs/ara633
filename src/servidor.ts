// servidor.ts — HTTP local do ARA 633, só em 127.0.0.1:6330.
// Serve o corredor do almoxarifado e a API JSON de sincronização.
// Nenhuma rota conecta integração externa: o cálculo é sobre o JSON
// enviado no corpo, e credenciais nunca voltam sem máscara.

import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { executarDemo, entradaDemo } from "./demo.ts";
import { paginaHtml } from "./pagina.ts";
import { sincronizar, ErroEstoque } from "./estoque.ts";

export const PORTA_PADRAO = 6330;
export const VERSAO = "1.0.0";
const LIMITE_CORPO = 1024 * 1024;

function responderJson(res: ServerResponse, status: number, dados: unknown): void {
  const corpo = JSON.stringify(dados);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(corpo),
    "cache-control": "no-store",
  });
  res.end(corpo);
}

async function lerJson(req: IncomingMessage): Promise<unknown> {
  const pedacos: Buffer[] = [];
  let total = 0;
  for await (const pedaco of req) {
    const buffer = pedaco as Buffer;
    total += buffer.length;
    if (total > LIMITE_CORPO) throw new ErroEstoque("corpo da requisição grande demais");
    pedacos.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(pedacos).toString("utf8"));
  } catch {
    throw new ErroEstoque("corpo não é JSON válido");
  }
}

/** Exemplo para a bancada, sem a credencial fictícia. */
function entradaExemploSemSegredo(): string {
  const entrada = entradaDemo() as { canais: Array<Record<string, unknown>> };
  for (const canal of entrada.canais) delete canal.integracao;
  return JSON.stringify(entrada, null, 2);
}

export function criarServidor(): Server {
  const demo = executarDemo();
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const caminho = url.pathname;
    try {
      if (caminho === "/") {
        if (req.method !== "GET") {
          return responderJson(res, 405, { ok: false, erro: "método não permitido" });
        }
        const html = paginaHtml(demo, entradaExemploSemSegredo());
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "content-length": Buffer.byteLength(html),
          "cache-control": "no-store",
        });
        return res.end(html);
      }
      if (caminho === "/api/health") {
        if (req.method !== "GET") {
          return responderJson(res, 405, { ok: false, erro: "método não permitido" });
        }
        return responderJson(res, 200, {
          ok: true,
          agente: "ara633",
          nome: "Ponte de Estoque",
          versao: VERSAO,
          porta: PORTA_PADRAO,
        });
      }
      if (caminho === "/api/demo") {
        if (req.method !== "GET") {
          return responderJson(res, 405, { ok: false, erro: "método não permitido" });
        }
        return responderJson(res, 200, { ok: true, relatorio: demo });
      }
      if (caminho === "/api/sincronizar") {
        if (req.method !== "POST") {
          return responderJson(res, 405, { ok: false, erro: "use POST /api/sincronizar" });
        }
        const corpo = await lerJson(req);
        const estoque =
          typeof corpo === "object" && corpo !== null && "estoque" in corpo
            ? (corpo as { estoque: unknown }).estoque
            : corpo;
        return responderJson(res, 200, { ok: true, relatorio: sincronizar(estoque) });
      }
      return responderJson(res, 404, { ok: false, erro: `rota não encontrada: ${caminho}` });
    } catch (erro) {
      if (erro instanceof ErroEstoque) {
        return responderJson(res, 400, { ok: false, erro: erro.message });
      }
      return responderJson(res, 500, { ok: false, erro: "erro interno" });
    }
  });
}

export function servir(porta: number = PORTA_PADRAO): Server {
  const servidor = criarServidor();
  servidor.listen(porta, "127.0.0.1", () => {
    console.log(`ARA 633 · Ponte de Estoque em http://127.0.0.1:${porta}/ (só nesta máquina)`);
  });
  return servidor;
}

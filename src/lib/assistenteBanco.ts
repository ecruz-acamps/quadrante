// Assistente (IA): roda a consulta numa conexão separada do SQLite, aberta SÓ PARA LEITURA (readOnly + query_only),
// num processo à parte com tempo limite: uma consulta pesada não trava o Quadrante (o processo é encerrado à força,
// o que uma thread não permitiria durante uma consulta do SQLite) e nunca grava nada.
import path from "node:path";
import { spawn } from "node:child_process";
import { valorLegivel, type ResultadoConsulta } from "./assistenteSql";

export const LIMITE_LINHAS = 500;
const TEMPO_LIMITE_MS = 10_000;

// mesmo arquivo que o Prisma usa: file:./x.db é relativo à pasta prisma/
export function arquivoDoBanco(url = process.env.DATABASE_URL ?? ""): string {
  if (!url.startsWith("file:")) throw new Error("O assistente só funciona com o banco SQLite (DATABASE_URL=file:...).");
  const arquivo = url.slice(5).split("?")[0];
  return path.isAbsolute(arquivo) ? arquivo : path.resolve(process.cwd(), "prisma", arquivo);
}

// código do processo (node -e): lê { arquivo, sql, limite } da entrada e escreve o resultado em JSON na saída
const CODIGO = `
let DatabaseSync;
try {
  ({ DatabaseSync } = require("node:sqlite"));
} catch {
  process.stdout.write(JSON.stringify({ ok: false, erro: "O Node deste servidor (" + process.version + ") não tem o SQLite embutido: atualize para o Node 22.13 ou mais novo." }));
  process.exit(0);
}
let entrada = "";
process.stdin.on("data", (d) => (entrada += d));
process.stdin.on("end", () => {
  let saida;
  try {
    const { arquivo, sql, limite } = JSON.parse(entrada);
    const db = new DatabaseSync(arquivo, { readOnly: true });
    db.exec("PRAGMA query_only = ON; PRAGMA busy_timeout = 3000;");
    const st = db.prepare("SELECT * FROM (" + sql + ") LIMIT " + (limite + 1));
    if (typeof st.setReturnArrays === "function") st.setReturnArrays(true);
    const linhas = st.all();
    let colunas = typeof st.columns === "function" ? st.columns().map((c) => c.name) : null;
    if (!colunas) colunas = linhas.length && !Array.isArray(linhas[0]) ? Object.keys(linhas[0]) : [];
    const lista = linhas.map((l) => (Array.isArray(l) ? l : Object.values(l)).map((v) =>
      typeof v === "bigint" ? Number(v) : v instanceof Uint8Array ? "[binário]" : v));
    db.close();
    saida = { ok: true, colunas, linhas: lista };
  } catch (e) {
    saida = { ok: false, erro: String((e && e.message) || e) };
  }
  process.stdout.write(JSON.stringify(saida));
});
`;

export function executarLeitura(sql: string, arquivo = arquivoDoBanco()): Promise<ResultadoConsulta> {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ["--no-warnings", "-e", CODIGO], { stdio: ["pipe", "pipe", "pipe"], env: { PATH: process.env.PATH ?? "", NODE_ENV: "production" } });
    let saida = "";
    let erroTexto = "";
    let fim = false;
    const terminar = (f: () => void) => {
      if (fim) return;
      fim = true;
      clearTimeout(relogio);
      f();
    };
    const relogio = setTimeout(() => {
      p.kill("SIGKILL");
      terminar(() => reject(new Error(`A consulta passou de ${TEMPO_LIMITE_MS / 1000} segundos e foi cancelada.`)));
    }, TEMPO_LIMITE_MS);
    p.stdout.on("data", (d) => (saida += d));
    p.stderr.on("data", (d) => (erroTexto += d));
    p.on("error", (e) => terminar(() => reject(e)));
    p.on("close", () =>
      terminar(() => {
        let m: { ok: true; colunas: string[]; linhas: unknown[][] } | { ok: false; erro: string };
        try {
          m = JSON.parse(saida);
        } catch {
          return reject(new Error(erroTexto.trim().split("\n").pop() || "A consulta não devolveu resultado."));
        }
        if (!m.ok) return reject(new Error(m.erro));
        const truncado = m.linhas.length > LIMITE_LINHAS;
        const linhas = m.linhas.slice(0, LIMITE_LINHAS).map((l) => l.map(valorLegivel));
        resolve({ colunas: m.colunas, linhas, total: linhas.length, truncado });
      }),
    );
    p.stdin.end(JSON.stringify({ arquivo, sql, limite: LIMITE_LINHAS }));
  });
}

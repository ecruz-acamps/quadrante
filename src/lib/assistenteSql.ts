// Assistente (IA): regras puras das consultas que o Gemini escreve. Só uma consulta de leitura (SELECT/WITH) por vez,
// sem tocar nas tabelas de contas, tokens e imagens. Além desta checagem, a consulta roda numa conexão do SQLite aberta
// só para leitura (assistenteBanco.ts): mesmo que algo escape daqui, o banco não aceita gravação.

// contas e senhas, token do OneDrive, imagens (selfie e foto) e controle interno do Prisma/SQLite
export const TABELAS_BLOQUEADAS = ["Usuario", "UsuarioMissao", "IntegracaoOneDrive", "FichaOnlineSelfie", "PessoaFoto", "SincronizacaoFotos", "KdResposta", "KdIdentificacao", "_prisma_migrations"];
// colunas que não saem nem das tabelas liberadas
export const COLUNAS_BLOQUEADAS = ["contraSenha"];

// (replace() fica liberado: é função de texto; REPLACE INTO esbarra na conexão só leitura)
const PROIBIDAS = ["insert", "update", "delete", "drop", "alter", "create", "attach", "detach", "pragma", "vacuum", "reindex", "analyze", "begin", "commit", "rollback", "savepoint", "release", "load_extension", "readfile", "writefile"];

export const LIMITE_SQL = 8000;

// tira comentários e o conteúdo das strings ('...'), para as checagens de palavras não confundirem texto com comando
function semTextoNemComentario(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:[^']|'')*'/g, "''");
}

const palavra = (p: string) => new RegExp(`(^|[^A-Za-z0-9_])${p}($|[^A-Za-z0-9_])`, "i");

export function validarConsulta(entrada: string): { sql: string } | { erro: string } {
  let sql = String(entrada ?? "").trim();
  if (!sql) return { erro: "Consulta vazia." };
  if (sql.length > LIMITE_SQL) return { erro: "Consulta grande demais." };
  sql = sql.replace(/;\s*$/, "").trim();
  const limpo = semTextoNemComentario(sql);
  if (limpo.includes(";")) return { erro: "Só uma consulta por vez (sem ';' no meio)." };
  if (!/^\s*(select|with)\b/i.test(limpo)) return { erro: "Só consultas de leitura (SELECT ou WITH)." };
  for (const p of PROIBIDAS) if (palavra(p).test(limpo)) return { erro: `Comando não permitido: ${p.toUpperCase()}.` };
  if (/sqlite_/i.test(limpo)) return { erro: "As tabelas internas do SQLite não podem ser consultadas." };
  for (const t of TABELAS_BLOQUEADAS) if (palavra(t).test(limpo)) return { erro: `A tabela ${t} não pode ser consultada (contas, tokens, imagens ou o KD, que é confidencial).` };
  for (const c of COLUNAS_BLOQUEADAS) if (palavra(c).test(limpo)) return { erro: `A coluna ${c} não pode ser consultada.` };
  return { sql };
}

// o schema.prisma sem os modelos bloqueados e sem as colunas bloqueadas, para o Gemini saber as tabelas e colunas
// (os comentários do schema explicam o significado de cada campo)
export function esquemaParaIA(schema: string): string {
  const semGerador = schema.replace(/^(generator|datasource)\s+\w+\s*\{[\s\S]*?^\}\s*$/gm, "");
  const blocos = semGerador.split(/(?=^model\s+\w+\s*\{)/m);
  return blocos
    .filter((b) => {
      const m = /^model\s+(\w+)/.exec(b);
      return !m || !TABELAS_BLOQUEADAS.includes(m[1]);
    })
    .map((b) =>
      b
        .split("\n")
        .filter((l) => !COLUNAS_BLOQUEADAS.some((c) => new RegExp(`^\\s*${c}\\s`).test(l)))
        // relações com modelos bloqueados também saem, para o Gemini não tentar juntar com eles
        .filter((l) => !TABELAS_BLOQUEADAS.some((t) => new RegExp(`^\\s*\\w+\\s+${t}(\\[\\]|\\?)?(\\s|$)`).test(l)))
        .join("\n"),
    )
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type ResultadoConsulta = {
  colunas: string[];
  linhas: unknown[][];
  total: number; // linhas devolvidas (até o limite)
  truncado: boolean; // havia mais linhas que o limite
};

// valores do SQLite para a tela e para o Gemini: datas do Prisma vêm em milissegundos; binários não saem
export function valorLegivel(v: unknown): unknown {
  if (v == null) return null;
  if (typeof v === "bigint") return Number(v);
  if (v instanceof Uint8Array) return "[binário]";
  return v;
}

// resultado resumido para mandar ao Gemini: até `max` linhas e um teto de caracteres
export function resultadoParaIA(r: ResultadoConsulta, max = 100, maxChars = 30000) {
  const linhas: unknown[][] = [];
  let tamanho = 0;
  for (const l of r.linhas.slice(0, max)) {
    tamanho += JSON.stringify(l).length;
    if (tamanho > maxChars) break;
    linhas.push(l);
  }
  return {
    colunas: r.colunas,
    linhas,
    total_de_linhas: r.total,
    mais_linhas_que_o_limite: r.truncado,
    ...(linhas.length < r.linhas.length ? { observacao: `Só as primeiras ${linhas.length} linhas foram enviadas; o usuário vê a tabela completa na tela.` } : {}),
  };
}

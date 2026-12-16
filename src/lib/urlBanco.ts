// Endereço do banco SQLite com a fila de gravação: o SQLite grava uma coisa por vez, e várias conexões do mesmo
// processo disputando a gravação travam umas às outras (num teste com 50 fichas enviadas ao mesmo tempo, 49
// falharam por tempo esgotado). Com uma conexão só, os pedidos entram numa fila do Prisma e são atendidos em ordem
// (1000 envios simultâneos: nenhuma falha). Parâmetros já escritos no DATABASE_URL do .env são mantidos.
//   connection_limit=1  uma conexão por processo (a fila)
//   pool_timeout=60     quanto um pedido pode esperar na fila, em segundos (padrão 10)
//   socket_timeout=15   quanto esperar outro processo soltar o banco (backup, atualização), em segundos (padrão 5)
export const PARAMETROS_SQLITE = { connection_limit: "1", pool_timeout: "60", socket_timeout: "15" } as const;

// Transações também esperam a vez na fila (padrão: 2 s para começar e 5 s para terminar).
export const TRANSACOES = { maxWait: 60_000, timeout: 60_000 } as const;

export function urlDoBanco(url: string | undefined): string | undefined {
  if (!url || !url.startsWith("file:")) return url;
  const i = url.indexOf("?");
  const base = i < 0 ? url : url.slice(0, i);
  const params = new URLSearchParams(i < 0 ? "" : url.slice(i + 1));
  for (const [k, v] of Object.entries(PARAMETROS_SQLITE)) if (!params.has(k)) params.set(k, v);
  return `${base}?${params.toString()}`;
}

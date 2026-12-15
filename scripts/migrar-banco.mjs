// Aplica as migrações pendentes do Prisma COM O SISTEMA NO AR.
//
// Por quê: com o banco em modo WAL, o app e o Litestream mantêm o banco aberto o tempo todo, e o
// `prisma migrate deploy` exige acesso exclusivo ao arquivo: falha com "database is locked" enquanto o sistema
// estiver no ar. Aqui as migrações usam uma conexão comum (convive com o WAL e com a réplica):
//  - sem migração pendente, não escreve nada;
//  - cada migração roda numa transação só, junto com o registro dela em _prisma_migrations (o mesmo que o
//    Prisma grava: checksum SHA-256 do migration.sql, datas em ms): ou entra inteira, ou nada muda;
//  - as chaves estrangeiras ficam desligadas nesta conexão (como o Prisma faz ao recriar tabelas: sem isso um
//    DROP TABLE apagaria em cascata) e são conferidas com foreign_key_check antes de confirmar.
// Banco novo (sem _prisma_migrations) ou Node sem node:sqlite: usa o próprio `prisma migrate deploy`.
//
// Uso (na pasta do sistema, como o usuário do sistema): node scripts/migrar-banco.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const pasta = process.cwd();
const pastaMigracoes = path.join(pasta, "prisma", "migrations");

function usarPrisma(motivo) {
  console.log(`${motivo}: usando o prisma migrate deploy`);
  const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}

function caminhoBanco() {
  let url = process.env.DATABASE_URL;
  if (!url) {
    try {
      const linha = fs.readFileSync(path.join(pasta, ".env"), "utf8").split("\n").find((l) => /^\s*DATABASE_URL\s*=/.test(l));
      if (linha) url = linha.replace(/^\s*DATABASE_URL\s*=\s*/, "").trim().replace(/^["']|["']$/g, "");
    } catch {
      // sem .env
    }
  }
  if (!url || !url.startsWith("file:")) return null;
  const arq = url.slice(5).split("?")[0];
  return path.isAbsolute(arq) ? arq : path.resolve(pasta, "prisma", arq); // o Prisma resolve a partir da pasta do schema
}

let DatabaseSync;
try {
  ({ DatabaseSync } = await import("node:sqlite"));
} catch {
  usarPrisma("Node sem node:sqlite");
}
const arqBanco = caminhoBanco();
if (!arqBanco || !fs.existsSync(arqBanco)) usarPrisma("banco ainda não existe");

const db = new DatabaseSync(arqBanco, { enableForeignKeyConstraints: false });
db.exec("PRAGMA busy_timeout = 15000");
const temTabela = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_prisma_migrations'").get();
if (!temTabela) {
  db.close();
  usarPrisma("banco sem histórico de migrações");
}

const registros = () => db.prepare("SELECT migration_name AS nome, finished_at AS fim, rolled_back_at AS desfeita FROM _prisma_migrations").all();
const travadas = registros().filter((r) => r.fim == null && r.desfeita == null);
if (travadas.length) {
  console.error(`Migração que falhou antes e precisa de atenção: ${travadas.map((r) => r.nome).join(", ")}`);
  process.exit(1);
}

const todas = fs
  .readdirSync(pastaMigracoes, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(pastaMigracoes, d.name, "migration.sql")))
  .map((d) => d.name)
  .sort();
const aplicadas = new Set(registros().filter((r) => r.fim != null && r.desfeita == null).map((r) => r.nome));
const pendentes = todas.filter((n) => !aplicadas.has(n));
if (!pendentes.length) {
  console.log(`Banco em dia (${todas.length} migrações aplicadas).`);
  process.exit(0);
}

console.log(`${pendentes.length} migração(ões) pendente(s).`);
for (const nome of pendentes) {
  const sql = fs.readFileSync(path.join(pastaMigracoes, nome, "migration.sql"), "utf8");
  const checksum = crypto.createHash("sha256").update(sql).digest("hex");
  const inicio = Date.now();
  db.exec("BEGIN IMMEDIATE");
  try {
    // outra execução pode ter aplicado enquanto esta esperava a vez
    const ja = db.prepare("SELECT 1 FROM _prisma_migrations WHERE migration_name = ? AND rolled_back_at IS NULL").get(nome);
    if (ja) {
      db.exec("ROLLBACK");
      continue;
    }
    db.exec(sql);
    const violacoes = db.prepare("PRAGMA foreign_key_check").all();
    if (violacoes.length) throw new Error(`chaves estrangeiras inválidas depois da migração (${violacoes.length}), por exemplo na tabela ${violacoes[0].table}`);
    db.prepare(
      "INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count) VALUES (?, ?, ?, ?, NULL, NULL, ?, 1)",
    ).run(crypto.randomUUID(), checksum, Date.now(), nome, inicio);
    db.exec("COMMIT");
    console.log(`  ✓ ${nome}`);
  } catch (e) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // a transação já foi desfeita
    }
    console.error(`  ✗ ${nome}: ${e instanceof Error ? e.message : e}`);
    console.error("Nada desta migração foi aplicado; o banco ficou como estava antes dela.");
    process.exit(1);
  }
}
db.close();
console.log("Migrações aplicadas.");

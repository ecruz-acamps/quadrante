/*
 * Teste de restauração: baixa o backup MAIS RECENTE do OneDrive, descriptografa, extrai numa pasta temporária
 * e confere o banco restaurado (integridade + contagem de pessoas), sem tocar no banco de produção.
 * Se houver backup do app dos núcleos (Backups/App dos nucleos), confere o mais recente dele também.
 * Rode antes de cada evento e a cada poucos meses.
 * Uso: npx tsx scripts/testar-restauracao.ts
 */
import "dotenv/config";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { db } from "../src/lib/db";
import { verificarSnapshot } from "../src/lib/snapshotDb";
import { descriptografarArquivo } from "../src/lib/criptografia";
import { oneDrive } from "../src/lib/oneDrive";
import { pastaBackups, listarBackups, baixarBackup, PASTA_BACKUPS_NUCLEOS, PREFIXO_NUCLEOS } from "../src/lib/backupOneDrive";

const execFileAsync = promisify(execFile);

async function main() {
  const senha = process.env.BACKUP_PASSPHRASE;
  if (!senha) throw new Error("BACKUP_PASSPHRASE não configurada.");
  const trabalho = await fs.mkdtemp(path.join(os.tmpdir(), "qd-restore-"));
  try {
    const od = oneDrive(db);
    const arquivos = await listarBackups(od, await pastaBackups(od));
    const ultimo = arquivos.filter((a) => a.name.endsWith(".tar.gz.gpg")).at(-1);
    if (!ultimo) throw new Error("Nenhum backup criptografado (.tar.gz.gpg) encontrado no OneDrive.");
    console.log("Backup mais recente:", ultimo.name, ultimo.createdDateTime);

    const cifrado = path.join(trabalho, "backup.tar.gz.gpg");
    await baixarBackup(od, ultimo, cifrado);
    const tar = path.join(trabalho, "backup.tar.gz");
    await descriptografarArquivo(cifrado, tar, senha);
    await execFileAsync("tar", ["-xzf", tar, "-C", trabalho]);

    const restaurado = await verificarSnapshot(path.join(trabalho, "prisma", "quadrante.db"));
    if (!restaurado.ok) throw new Error(`Banco restaurado reprovado: ${restaurado.detalhe}`);
    const envTexto = await fs.readFile(path.join(trabalho, ".env"), "utf8");
    const chaves = ["AUTH_SECRET", "DATABASE_URL"].filter((k) => new RegExp(`^${k}=`, "m").test(envTexto));
    const agora = await db.pessoa.count();
    console.log(`Banco restaurado: integridade ok, ${restaurado.pessoas} pessoas (produção agora: ${agora}).`);
    console.log(`.env restaurado contém: ${chaves.join(", ") || "nenhuma chave esperada"}.`);
    if (chaves.length < 2) throw new Error(".env restaurado incompleto.");

    // app dos núcleos (arquivo à parte, mesma senha)
    const doApp = (await listarBackups(od, await od.garantirPasta(PASTA_BACKUPS_NUCLEOS), PREFIXO_NUCLEOS)).at(-1);
    if (doApp) {
      console.log("Backup mais recente do app dos núcleos:", doApp.name, doApp.createdDateTime);
      const pastaApp = path.join(trabalho, "nucleos");
      await fs.mkdir(pastaApp);
      await baixarBackup(od, doApp, path.join(pastaApp, "backup.tar.gz.gpg"));
      await descriptografarArquivo(path.join(pastaApp, "backup.tar.gz.gpg"), path.join(pastaApp, "backup.tar.gz"), senha);
      await execFileAsync("tar", ["-xzf", path.join(pastaApp, "backup.tar.gz"), "-C", pastaApp]);
      const app = await verificarSnapshot(path.join(pastaApp, "prisma", "nucleos.db"), "Ficha");
      if (!app.ok) throw new Error(`Banco do app dos núcleos restaurado reprovado: ${app.detalhe}`);
      const envApp = await fs.readFile(path.join(pastaApp, ".env"), "utf8");
      if (!/^AUTH_SECRET=/m.test(envApp) || !/^DATABASE_URL=/m.test(envApp)) throw new Error(".env do app dos núcleos restaurado incompleto.");
      console.log(`App dos núcleos: integridade ok, ${app.pessoas} fichas.`);
    } else {
      console.log("Sem backup do app dos núcleos no OneDrive (normal se ele não estiver instalado neste servidor).");
    }
    console.log("RESTAURAÇÃO OK.");
  } finally {
    await fs.rm(trabalho, { recursive: true, force: true });
  }
}

main()
  .catch((err) => {
    console.error("RESTAURAÇÃO FALHOU:", err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

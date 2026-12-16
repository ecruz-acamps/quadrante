// Backup do app dos núcleos (ecruz-acamps/fichas-online), que roda no mesmo servidor do Quadrante: o backup diário
// (scripts/backup-to-drive.ts) também copia o banco e o .env dele, num arquivo à parte (nucleos-backup-*.tar.gz.gpg,
// pasta Backups/App dos nucleos do OneDrive), criptografado com a mesma BACKUP_PASSPHRASE.
import path from "node:path";

// pasta do app; o install.sh dele usa /opt/quadrante-nucleos (NUCLEOS_DIR no .env do Quadrante muda)
export const pastaDoAppDosNucleos = () => process.env.NUCLEOS_DIR || "/opt/quadrante-nucleos";

// caminho do banco SQLite do app, lido do DATABASE_URL do .env dele. Caminho relativo é a partir da pasta prisma
// (regra do Prisma). null se não houver DATABASE_URL de SQLite.
export function bancoDoAppDosNucleos(appDir: string, envTexto: string): string | null {
  const linha = envTexto.split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
  if (!linha) return null;
  let valor = linha.slice(linha.indexOf("=") + 1).trim();
  if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) valor = valor.slice(1, -1);
  if (!valor.startsWith("file:")) return null;
  const arquivo = valor.slice("file:".length).split("?")[0];
  if (!arquivo) return null;
  return path.isAbsolute(arquivo) ? arquivo : path.resolve(appDir, "prisma", arquivo);
}

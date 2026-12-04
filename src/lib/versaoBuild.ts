import fs from "node:fs";
import path from "node:path";

// Identificador do build que está no ar (.next/BUILD_ID). Cada atualização gera um novo: a página aberta antes dela
// chama Server Actions que não existem mais. Lido uma vez por processo (a atualização reinicia o servidor).
let cache: string | null | undefined;
export function buildNoAr(): string | null {
  if (cache !== undefined) return cache;
  try {
    cache = fs.readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim() || null;
  } catch {
    cache = null; // desenvolvimento (next dev) ou build ausente: sem aviso de versão
  }
  return cache;
}

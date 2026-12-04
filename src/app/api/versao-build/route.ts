import { buildNoAr } from "@/lib/versaoBuild";

// Público (também usado pelas páginas de inscrição): só o identificador do build, para a página saber se ficou velha.
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ build: buildNoAr() }, { headers: { "Cache-Control": "no-store" } });
}

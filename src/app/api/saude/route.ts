import { db } from "@/lib/db";

// Sem login: o vigia da alta disponibilidade (no outro servidor) usa isto para saber se este está no ar.
// Só diz se o sistema e o banco respondem; não expõe dados nem versão.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.$queryRawUnsafe("SELECT 1");
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

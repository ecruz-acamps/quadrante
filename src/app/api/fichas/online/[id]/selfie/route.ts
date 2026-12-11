import { usuarioDaApi } from "@/lib/apiAuth";
import { podeAcessarMissao } from "@/lib/autorizacao";
import { db } from "@/lib/db";
import { podeVerSelfie } from "@/lib/selfie";

// Selfie enviada na ficha online. Só SUPER, ADMIN e a secretaria, nas missões a que têm acesso; ADMIN e secretaria
// só depois da ficha confirmada (antes disso a conferência é do superadmin). Coordenador nunca. Sem cache compartilhado.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return new Response("Selfie inválida.", { status: 400 });

  const auth = await usuarioDaApi();
  if ("resposta" in auth) return auth.resposta;
  const { usuario } = auth;
  if (!podeVerSelfie(usuario.role)) return new Response("Sem acesso.", { status: 403 });

  const ficha = await db.fichaOnline.findUnique({
    where: { id },
    select: { missaoId: true, status: true, selfie: { select: { dados: true, atualizadaEm: true } } },
  });
  if (!ficha || !(await podeAcessarMissao(usuario, ficha.missaoId))) return new Response("Sem acesso.", { status: 403 });
  if (usuario.role !== "SUPER" && ficha.status !== "CONFIRMADA") return new Response("Sem acesso.", { status: 403 });
  if (!ficha.selfie) return new Response("Sem selfie.", { status: 404 });

  return new Response(Buffer.from(ficha.selfie.dados), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-cache",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": 'inline; filename="selfie.jpg"',
      "Last-Modified": ficha.selfie.atualizadaEm.toUTCString(),
    },
  });
}

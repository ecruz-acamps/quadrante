import { usuarioDaApi } from "@/lib/apiAuth";
import { podeAcessarMissao } from "@/lib/autorizacao";
import { db } from "@/lib/db";
import { podeConferirFichaOnline } from "@/lib/selfie";
import { pdfDaFichaOnline } from "@/lib/fichaOnlinePdf";

// PDF da ficha online preenchida (com a selfie): quem confere a ficha (SUPER, ADMIN, secretaria), nas suas missões.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return new Response("Ficha inválida.", { status: 400 });
  const auth = await usuarioDaApi();
  if ("resposta" in auth) return auth.resposta;
  const { usuario } = auth;
  if (!podeConferirFichaOnline(usuario.role)) return new Response("Sem acesso.", { status: 403 });
  const ficha = await db.fichaOnline.findUnique({ where: { id }, select: { missaoId: true } });
  if (!ficha || !(await podeAcessarMissao(usuario, ficha.missaoId))) return new Response("Sem acesso.", { status: 403 });
  const gerado = await pdfDaFichaOnline(id);
  if (!gerado) return new Response("Ficha ainda não preenchida.", { status: 404 });
  const nomeAscii = gerado.nome.normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/["\\]/g, "");
  return new Response(Buffer.from(gerado.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${nomeAscii}"; filename*=UTF-8''${encodeURIComponent(gerado.nome)}`,
    },
  });
}

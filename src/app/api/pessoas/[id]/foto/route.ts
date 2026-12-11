import { getContextoCoordenador, requireQualquerUsuario } from "@/lib/auth";
import { usuarioDaApi } from "@/lib/apiAuth";
import { db } from "@/lib/db";

// Foto da pessoa (vinda das pré-fichas). SUPER, ADMIN e secretaria veem qualquer servo; o coordenador, só os do
// próprio setor nas missões dele. Nunca vai para cache compartilhado; o navegador guarda por 1 dia (?v=versão muda
// quando a pessoa troca a foto).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const pessoaId = Number((await params).id);
  if (!Number.isSafeInteger(pessoaId) || pessoaId <= 0) return new Response("Foto inválida.", { status: 400 });

  const quem = await requireQualquerUsuario();
  if (quem.role === "COORDENADOR") {
    const { setor, missaoIds } = await getContextoCoordenador(quem);
    const doSetor = setor && (await db.servo.findFirst({ where: { pessoaId, setor, missaoId: { in: missaoIds } }, select: { id: true } }));
    if (!doSetor) return new Response("Sem acesso.", { status: 403 });
  } else {
    const auth = await usuarioDaApi();
    if ("resposta" in auth) return auth.resposta;
  }

  const foto = await db.pessoaFoto.findUnique({ where: { pessoaId }, select: { dados: true, versao: true } });
  if (!foto) return new Response("Sem foto.", { status: 404 });
  return new Response(Buffer.from(foto.dados), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=86400",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": 'inline; filename="foto.jpg"',
      ETag: `"${foto.versao}"`,
    },
  });
}

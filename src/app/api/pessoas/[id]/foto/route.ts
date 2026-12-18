import { getContextoCoordenador, requireQualquerUsuario } from "@/lib/auth";
import { usuarioDaApi } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { mesmaVersao } from "@/lib/etag";

// Foto da pessoa (vinda das pré-fichas). SUPER, ADMIN e secretaria veem qualquer servo; o coordenador, só os do
// próprio setor nas missões dele. Nunca vai para cache compartilhado; o navegador guarda por 1 dia (?v=versão muda
// quando a pessoa troca a foto).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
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

  // o navegador já tem esta versão (pergunta com If-None-Match quando o cache vence): responde 304 sem ler a foto.
  // A /servos mostra centenas de fotos de até 300 KB; ler cada uma do banco só para confirmar que não mudou pesava.
  const atual = await db.pessoaFoto.findUnique({ where: { pessoaId }, select: { versao: true } });
  if (!atual) return new Response("Sem foto.", { status: 404 });
  const etag = `"${atual.versao}"`;
  const cabecalhos = {
    "Cache-Control": "private, max-age=86400",
    ETag: etag,
  };
  if (mesmaVersao(req.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers: cabecalhos });

  const foto = await db.pessoaFoto.findUnique({ where: { pessoaId }, select: { dados: true, versao: true } });
  if (!foto) return new Response("Sem foto.", { status: 404 });
  // os bytes vão direto na resposta (sem Buffer.from, que fazia uma segunda cópia da foto na memória)
  return new Response(foto.dados, {
    headers: {
      ...cabecalhos,
      ETag: `"${foto.versao}"`,
      "Content-Type": "image/jpeg",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": 'inline; filename="foto.jpg"',
    },
  });
}


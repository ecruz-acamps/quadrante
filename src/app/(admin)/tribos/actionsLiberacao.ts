"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { podeAcessarMissao } from "@/lib/autorizacao";
import { db } from "@/lib/db";
import { enviarNeocampistasPrefichas, prefichasParaMissao } from "@/lib/prefichas";

// "QUADRANTE OK - Liberar Evangelização": a secretaria confirma que as tribos estão prontas e a Evangelização
// passa a poder baixar as fichas separadas por tribo. Com a integração das pré-fichas ligada, os neocampistas da
// missão saem da fila de espera lá (pelo CPF), com a tribo. Desfazer volta a bloquear o download (não mexe na fila).
export async function liberarEvangelizacaoAction(missaoId: number, liberar: boolean): Promise<{ erro?: string; avisoPrefichas?: string }> {
  const usuario = await requireUser();
  if (!(await podeAcessarMissao(usuario, missaoId))) return { erro: "Sem acesso a esta missão." };
  await db.missao.update({
    where: { id: missaoId },
    data: liberar
      ? { fichasEvangelizacaoLiberadasEm: new Date(), fichasEvangelizacaoLiberadasPor: usuario.nome }
      : { fichasEvangelizacaoLiberadasEm: null, fichasEvangelizacaoLiberadasPor: null },
  });
  let avisoPrefichas: string | undefined;
  if (liberar && prefichasParaMissao(missaoId)) {
    const r = await enviarNeocampistasPrefichas(missaoId);
    if (!r.ok) avisoPrefichas = `Liberado, mas as pré-fichas não foram atualizadas: ${r.erro} Use "Reenviar às pré-fichas".`;
  }
  revalidatePath("/tribos");
  revalidatePath("/evangelizacao");
  return { avisoPrefichas };
}

// "Reenviar às pré-fichas": manda de novo a lista atual (trocas de tribo, fichas novas ou excluídas)
export async function reenviarPrefichasAction(missaoId: number): Promise<{ erro?: string }> {
  const usuario = await requireUser();
  if (!(await podeAcessarMissao(usuario, missaoId))) return { erro: "Sem acesso a esta missão." };
  const m = await db.missao.findUnique({ where: { id: missaoId }, select: { fichasEvangelizacaoLiberadasEm: true } });
  if (!m?.fichasEvangelizacaoLiberadasEm) return { erro: "Libere a Evangelização antes de enviar às pré-fichas." };
  const r = await enviarNeocampistasPrefichas(missaoId);
  revalidatePath("/tribos");
  return r.ok ? {} : { erro: r.erro };
}

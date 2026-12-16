"use server";

// Fichas online já aprovadas pelo núcleo no app dos núcleos (o preenchimento, as contra-senhas e a conferência
// ficam lá; aqui chegam pela API em nucleosApi.ts). Depois de aprovada, desistência e correção são aqui, e o
// app fica sabendo na próxima conversa (o número volta livre lá).
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireUser } from "./auth";
import { exigirMissao } from "./autorizacao";
import { podeConferirFichaOnline } from "./selfie";
import { enviarPdfFichaOnline } from "./fichaOnlinePdf";
import { excluirFicha } from "./actions";
import { neocampistaDaFichaOnline, registrarDesistenciaFichaOnline } from "./desistencia";
import { liberarNumeroOnline } from "./fichaOnline";

const SEM_PERMISSAO = "Seu perfil não mexe nas fichas online.";
const NAO_APROVADA = "Esta ficha ainda não foi aprovada pelo núcleo: antes disso, desistência e correção são no app dos núcleos.";

async function fichaDaEquipe(id: number) {
  const usuario = await requireUser();
  if (!podeConferirFichaOnline(usuario.role)) throw new Error(SEM_PERMISSAO);
  const ficha = await db.fichaOnline.findUnique({ where: { id } });
  if (!ficha) throw new Error("Ficha não encontrada.");
  await exigirMissao(usuario, ficha.missaoId);
  return { usuario, ficha };
}

// desistiu: registra a desistência e libera o número (regra em desistencia.ts)
export async function desistiuFichaOnlineAction(id: number, motivoBruto: string) {
  const { usuario, ficha } = await fichaDaEquipe(id);
  if (ficha.status !== "CONFIRMADA") return { error: NAO_APROVADA };
  const r = await registrarDesistenciaFichaOnline(ficha.id, motivoBruto, usuario.nome);
  if (r.erro) return { error: r.erro };
  revalidatePath("/fichas/online");
  return { ok: true };
}

// apagar (teste, envio por engano, ficha a descartar): o número volta livre sem registrar desistência,
// e a ficha de Fichas (Neocampistas) ligada a ela é excluída junto
export async function apagarPreenchimentoFichaOnlineAction(id: number) {
  const { ficha } = await fichaDaEquipe(id);
  if (ficha.status !== "CONFIRMADA") return { error: NAO_APROVADA };
  // ainda em Fichas: exclui a ficha lá também (mesma regra e permissão do Excluir de Fichas)
  const neo = await neocampistaDaFichaOnline(ficha);
  if (neo) {
    const fd = new FormData();
    fd.set("id", String(neo));
    await excluirFicha(fd);
  }
  await db.$transaction((tx) => liberarNumeroOnline(tx, ficha.missaoId, ficha.numero));
  revalidatePath("/fichas/online");
  return { ok: true };
}

// envia (de novo) o PDF da ficha online ao OneDrive — botão na ficha, para quando o envio automático falhou
export async function enviarPdfFichaOnlineAction(id: number) {
  await fichaDaEquipe(id);
  const r = await enviarPdfFichaOnline(id);
  revalidatePath("/fichas");
  return r.ok ? { ok: true } : { error: r.erro };
}

"use server";

// Fichas online: o preenchimento, as contra-senhas, a conferência e o acompanhamento ficam no app dos núcleos; as
// aprovadas chegam pela API em nucleosApi.ts e entram em Fichas. Aqui fica só o reenvio do PDF ao OneDrive.
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireUser } from "./auth";
import { exigirMissao } from "./autorizacao";
import { podeConferirFichaOnline } from "./selfie";
import { enviarPdfFichaOnline } from "./fichaOnlinePdf";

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

// envia (de novo) o PDF da ficha online ao OneDrive — botão na ficha, para quando o envio automático falhou
export async function enviarPdfFichaOnlineAction(id: number) {
  await fichaDaEquipe(id);
  const r = await enviarPdfFichaOnline(id);
  revalidatePath("/fichas");
  return r.ok ? { ok: true } : { error: r.erro };
}

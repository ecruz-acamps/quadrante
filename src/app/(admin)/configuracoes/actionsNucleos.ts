"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { removeEnvValue, setEnvValue } from "@/lib/envFile";
import { montarChaveNucleos } from "@/lib/nucleosApiRegras";

export type EstadoNucleosApp = { erro?: string; ok?: string; chave?: string } | null;

// Gera (ou troca) a chave do app dos núcleos. A chave aparece uma vez só, para colar no app dos núcleos;
// a anterior deixa de valer na hora. Vai no .env, que a alta disponibilidade copia para a reserva.
export async function gerarChaveNucleosAction(): Promise<EstadoNucleosApp> {
  await requireRole("SUPER");
  const chave = montarChaveNucleos(crypto.randomBytes(30));
  await setEnvValue("NUCLEOS_API_CHAVE", chave);
  revalidatePath("/configuracoes");
  return { ok: "Chave gerada. Copie agora e cole no app dos núcleos: ela não aparece de novo.", chave };
}

export async function desligarNucleosAction(): Promise<EstadoNucleosApp> {
  await requireRole("SUPER");
  await removeEnvValue("NUCLEOS_API_CHAVE");
  revalidatePath("/configuracoes");
  return { ok: "App dos núcleos desligado: a chave deixou de valer." };
}

// endereço público do app dos núcleos: a ficha online antiga daqui (/ficha/...) manda para lá nas missões que usam o app,
// para os cartões impressos com o endereço do Quadrante continuarem valendo
export async function salvarEnderecoNucleosAction(endereco: string): Promise<EstadoNucleosApp> {
  await requireRole("SUPER");
  const e = endereco.trim().replace(/\/+$/, "");
  if (!e) {
    await removeEnvValue("NUCLEOS_APP_URL");
    revalidatePath("/configuracoes");
    return { ok: "Endereço do app removido." };
  }
  let url: URL;
  try {
    url = new URL(e);
  } catch {
    return { erro: "Endereço inválido. Ex.: https://nucleos.movimentocampista.com.br" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { erro: "O endereço precisa começar com https://" };
  await setEnvValue("NUCLEOS_APP_URL", url.origin);
  revalidatePath("/configuracoes");
  return { ok: "Endereço do app salvo." };
}

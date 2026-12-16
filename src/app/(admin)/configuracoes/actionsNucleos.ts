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

"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { removeEnvValue, setEnvValue } from "@/lib/envFile";
import { db } from "@/lib/db";
import { enviarPendentes, postarNaGovernanca } from "@/lib/cadezaoEnvio";

export type EstadoGovernanca = { erro?: string; ok?: string } | null;

// Grava o endereço e o token da Governança no .env só depois de um teste: um envio vazio tem de ser recusado por
// "dados inválidos" (400), o que prova que o endereço e o token estão certos sem gravar nada lá.
export async function salvarGovernancaAction(_prev: EstadoGovernanca, fd: FormData): Promise<EstadoGovernanca> {
  await requireRole("SUPER");
  const url = String(fd.get("url") ?? "").trim().replace(/\/+$/, "");
  const tokenNovo = String(fd.get("token") ?? "").trim();
  const token = tokenNovo || process.env.GOVERNANCA_CADEZAO_TOKEN || "";
  if (!/^https?:\/\/[^\s/]+/.test(url)) return { erro: "Informe o endereço da Governança, por exemplo https://governanca.exemplo.org." };
  if (token.length < 32) return { erro: "Cole o token do Cadezão (o mesmo CADEZAO_API_TOKEN da Governança, com 32 caracteres ou mais)." };
  const r = await postarNaGovernanca({}, { url, token });
  if (r.ok || r.status !== 400) return { erro: r.ok ? "A Governança aceitou um envio vazio: confira se o endereço é mesmo o da Governança." : r.erro };
  await setEnvValue("GOVERNANCA_URL", url);
  if (tokenNovo) await setEnvValue("GOVERNANCA_CADEZAO_TOKEN", tokenNovo);
  const envio = await enviarPendentes(db);
  revalidatePath("/configuracoes");
  revalidatePath("/cadezao");
  return { ok: `Conexão com a Governança funcionando.${envio.enviadas ? ` ${envio.enviadas} respostas pendentes foram entregues.` : ""}` };
}

export async function desligarGovernancaAction(): Promise<EstadoGovernanca> {
  await requireRole("SUPER");
  await removeEnvValue("GOVERNANCA_URL");
  await removeEnvValue("GOVERNANCA_CADEZAO_TOKEN");
  revalidatePath("/configuracoes");
  return { ok: "Conexão com a Governança removida. Novas respostas ficam guardadas até ela ser configurada de novo." };
}

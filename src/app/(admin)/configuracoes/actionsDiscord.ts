"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { removeEnvValue, setEnvValue } from "@/lib/envFile";
import { enviarDiscord, validarWebhookDiscord } from "@/lib/alertaDiscord";
import { CANAIS, type CanalAlerta } from "@/lib/canaisDiscord";
import { mensagemAlerta } from "@/lib/notificacoes";

export type EstadoDiscord = { erro?: string; ok?: string } | null;

const doId = (id: string) => CANAIS.find((c) => c.id === id) ?? null;

// Grava o webhook do canal no .env só depois de uma mensagem de teste chegar ao Discord. Vale na hora, sem reiniciar.
export async function salvarDiscordAction(id: CanalAlerta, _prev: EstadoDiscord, fd: FormData): Promise<EstadoDiscord> {
  await requireRole("SUPER");
  const c = doId(id);
  if (!c) return { erro: "Canal desconhecido." };
  const v = validarWebhookDiscord(String(fd.get("url") ?? ""));
  if ("erro" in v) return { erro: v.erro };
  const r = await enviarDiscord(v.url, mensagemAlerta(c.id, `Quadrante: ${c.nome}`, `Canal ligado. ${c.descricao}`));
  if ("erro" in r) return { erro: r.erro };
  await setEnvValue(c.env, v.url);
  revalidatePath("/configuracoes");
  return { ok: "Webhook salvo. Uma mensagem de teste foi enviada ao canal." };
}

export async function testarDiscordAction(id: CanalAlerta): Promise<EstadoDiscord> {
  await requireRole("SUPER");
  const c = doId(id);
  const url = c ? process.env[c.env] : undefined;
  if (!c || !url) return { erro: "Nenhum webhook configurado para este canal." };
  const r = await enviarDiscord(url, mensagemAlerta(c.id, `Quadrante: ${c.nome}`, "Mensagem de teste: os alertas deste tipo estão chegando aqui."));
  return "erro" in r ? { erro: r.erro } : { ok: "Mensagem de teste enviada. Confira o canal no Discord." };
}

export async function removerDiscordAction(id: CanalAlerta): Promise<EstadoDiscord> {
  await requireRole("SUPER");
  const c = doId(id);
  if (!c) return { erro: "Canal desconhecido." };
  await removeEnvValue(c.env);
  revalidatePath("/configuracoes");
  return { ok: "Canal desligado." };
}

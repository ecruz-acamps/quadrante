"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { removeEnvValue, setEnvValue } from "@/lib/envFile";
import { enviarDiscord, validarWebhookDiscord } from "@/lib/alertaDiscord";

export type EstadoDiscord = { erro?: string; ok?: string } | null;

const mensagemTeste = (texto: string) => ({
  username: "Quadrante",
  allowed_mentions: { parse: [] as string[] },
  embeds: [{ title: "Quadrante: alertas de erro", description: texto, color: 0x3f6d9e, timestamp: new Date().toISOString() }],
});

// Grava o webhook do Discord no .env só depois de uma mensagem de teste chegar ao canal. Vale na hora, sem reiniciar.
export async function salvarDiscordAction(_prev: EstadoDiscord, fd: FormData): Promise<EstadoDiscord> {
  await requireRole("SUPER");
  const v = validarWebhookDiscord(String(fd.get("url") ?? ""));
  if ("erro" in v) return { erro: v.erro };
  const r = await enviarDiscord(v.url, mensagemTeste("Alertas ligados. A partir de agora, os erros do sistema aparecem neste canal."));
  if ("erro" in r) return { erro: r.erro };
  await setEnvValue("DISCORD_WEBHOOK_URL", v.url);
  revalidatePath("/configuracoes");
  return { ok: "Webhook salvo. Uma mensagem de teste foi enviada ao canal." };
}

export async function testarDiscordAction(): Promise<EstadoDiscord> {
  await requireRole("SUPER");
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) return { erro: "Nenhum webhook configurado." };
  const r = await enviarDiscord(url, mensagemTeste("Mensagem de teste: os alertas de erro estão chegando aqui."));
  return "erro" in r ? { erro: r.erro } : { ok: "Mensagem de teste enviada. Confira o canal no Discord." };
}

export async function removerDiscordAction(): Promise<EstadoDiscord> {
  await requireRole("SUPER");
  await removeEnvValue("DISCORD_WEBHOOK_URL");
  revalidatePath("/configuracoes");
  return { ok: "Alertas no Discord desligados." };
}

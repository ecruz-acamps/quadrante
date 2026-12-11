"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { removeEnvValue, setEnvValue } from "@/lib/envFile";
import { chamarPrefichas, missaoInicialPrefichas, sincronizarMissaoPrefichas, type StatusPrefichas } from "@/lib/prefichas";
import { chaveValida, validarUrlPrefichas } from "@/lib/prefichasDados";

export type EstadoPrefichas = { erro?: string; ok?: string } | null;

// Grava endereço e chave no .env só depois de as pré-fichas aceitarem a chave. Chave em branco mantém a atual.
export async function salvarPrefichasAction(_prev: EstadoPrefichas, fd: FormData): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  const u = validarUrlPrefichas(String(fd.get("url") ?? ""));
  if ("erro" in u) return { erro: u.erro };
  const digitada = String(fd.get("chave") ?? "").trim();
  const chave = digitada || process.env.PREFICHAS_CHAVE || "";
  if (!chave) return { erro: "Cole a chave gerada nas pré-fichas (Configurações › Integração com o Quadrante)." };
  if (!chaveValida(chave)) return { erro: "A chave deve começar com pfq_ e ter 44 caracteres. Copie de novo nas pré-fichas." };
  const r = await chamarPrefichas<StatusPrefichas>("GET", "/status", undefined, { url: u.url, chave, timeoutMs: 10_000 });
  if (!r.ok) return { erro: r.erro };
  await setEnvValue("PREFICHAS_URL", u.url);
  await setEnvValue("PREFICHAS_CHAVE", chave);
  revalidatePath("/configuracoes");
  revalidatePath("/missoes");
  return { ok: `Conectado ao sistema de pré-fichas "${r.dados.acampamento}". Agora escolha a partir de qual missão sincronizar.` };
}

export async function testarPrefichasAction(): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  const r = await chamarPrefichas<StatusPrefichas>("GET", "/status", undefined, { timeoutMs: 10_000 });
  return r.ok ? { ok: `Conexão funcionando: "${r.dados.acampamento}" (tribos: ${r.dados.tribos.join(", ")}).` } : { erro: r.erro };
}

// Escolhe a partir de qual missão a integração vale e já sincroniza essas missões
export async function escolherInicioPrefichasAction(missaoId: number): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  if (!Number.isInteger(missaoId) || missaoId <= 0) return { erro: "Escolha a missão." };
  const m = await db.missao.findUnique({ where: { id: missaoId }, select: { nome: true } });
  if (!m) return { erro: "Missão não encontrada." };
  await setEnvValue("PREFICHAS_A_PARTIR_DE", String(missaoId));
  revalidatePath("/configuracoes");
  revalidatePath("/tribos");
  const r = await sincronizarTodasAction();
  return r?.erro ? r : { ok: `A integração vale a partir de "${m.nome}". ${r?.ok ?? ""}` };
}

// Cria/atualiza nas pré-fichas o acampamento de cada missão da integração (a escolhida e as cadastradas depois)
export async function sincronizarTodasAction(): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  const inicio = missaoInicialPrefichas();
  if (inicio === null) return { erro: "Escolha antes a partir de qual missão sincronizar." };
  const missoes = await db.missao.findMany({ where: { id: { gte: inicio } }, select: { id: true, nome: true }, orderBy: { id: "asc" } });
  const falhas: string[] = [];
  for (const m of missoes) {
    const r = await sincronizarMissaoPrefichas(m.id);
    if (!r.ok) falhas.push(`${m.nome}: ${r.erro}`);
  }
  revalidatePath("/missoes");
  if (falhas.length) return { erro: `${missoes.length - falhas.length} de ${missoes.length} sincronizada(s). Falharam: ${falhas.slice(0, 5).join(" | ")}` };
  return { ok: `${missoes.length} missão(ões) sincronizada(s) com as pré-fichas.` };
}

export async function desligarPrefichasAction(): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  await removeEnvValue("PREFICHAS_CHAVE");
  await removeEnvValue("PREFICHAS_URL");
  await removeEnvValue("PREFICHAS_A_PARTIR_DE");
  revalidatePath("/configuracoes");
  revalidatePath("/missoes");
  return { ok: "Integração com as pré-fichas desligada." };
}

// Fotos dos servos (foto da conta nas pré-fichas): busca agora, sem esperar a atualização automática de 6 em 6 horas
export async function atualizarFotosAction(): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  const { sincronizarFotos } = await import("@/lib/fotosPrefichas");
  const r = await sincronizarFotos();
  revalidatePath("/configuracoes");
  revalidatePath("/servos");
  if (!r.ok) return { erro: r.erro };
  return {
    ok: `${r.fotos} ${r.fotos === 1 ? "servo com foto" : "servos com foto"}` +
      (r.baixadas ? ` · ${r.baixadas} ${r.baixadas === 1 ? "foto nova ou trocada" : "fotos novas ou trocadas"}` : "") +
      (r.removidas ? ` · ${r.removidas} ${r.removidas === 1 ? "removida" : "removidas"} (tirada nas pré-fichas)` : "") +
      ".",
  };
}

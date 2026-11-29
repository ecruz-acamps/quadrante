"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { removeEnvValue, setEnvValue } from "@/lib/envFile";
import { chamarPrefichas, sincronizarMissaoPrefichas, type StatusPrefichas } from "@/lib/prefichas";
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
  return { ok: `Conectado ao sistema de pré-fichas "${r.dados.acampamento}". Agora sincronize as missões.` };
}

export async function testarPrefichasAction(): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  const r = await chamarPrefichas<StatusPrefichas>("GET", "/status", undefined, { timeoutMs: 10_000 });
  return r.ok ? { ok: `Conexão funcionando: "${r.dados.acampamento}" (tribos: ${r.dados.tribos.join(", ")}).` } : { erro: r.erro };
}

// Cria/atualiza nas pré-fichas o acampamento de cada missão
export async function sincronizarTodasAction(): Promise<EstadoPrefichas> {
  await requireRole("SUPER");
  const missoes = await db.missao.findMany({ select: { id: true, nome: true }, orderBy: { id: "asc" } });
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
  revalidatePath("/configuracoes");
  revalidatePath("/missoes");
  return { ok: "Integração com as pré-fichas desligada." };
}

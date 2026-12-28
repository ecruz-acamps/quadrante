"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { removeEnvValue, setEnvValue } from "@/lib/envFile";
import { MODELO_PADRAO, chamarGemini } from "@/lib/assistenteGemini";

export type EstadoAssistente = { erro?: string; ok?: string } | null;

// modelos "flash" que a chave enxerga, para sugerir quando o modelo digitado não existe
async function modelosDisponiveis(chave: string): Promise<string[]> {
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": chave }, signal: AbortSignal.timeout(15_000) });
    const d = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    return (d.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /flash/i.test(m.name))
      .map((m) => m.name.replace(/^models\//, ""))
      .slice(0, 8);
  } catch {
    return [];
  }
}

// Grava a chave, o modelo e o modo no .env só depois de uma pergunta de teste funcionar. Vale na hora, sem reiniciar.
export async function salvarAssistenteAction(_prev: EstadoAssistente, fd: FormData): Promise<EstadoAssistente> {
  await requireRole("SUPER");
  const chaveNova = String(fd.get("chave") ?? "").trim();
  const chave = chaveNova || process.env.GEMINI_API_KEY || "";
  const modelo = String(fd.get("modelo") ?? "").trim() || MODELO_PADRAO;
  const enviaDados = fd.get("enviaDados") === "on";
  if (!chave) return { erro: "Cole a chave da API do Gemini (Google AI Studio › Get API key)." };
  if (!/^[\w.-]+$/.test(modelo)) return { erro: "Nome de modelo inválido." };
  try {
    await chamarGemini({ chave, modelo, sistema: "Responda apenas: OK", conteudos: [{ role: "user", parts: [{ text: "Teste" }] }] });
  } catch (e) {
    let erro = (e as Error).message;
    if (/Modelo do Gemini não encontrado/.test(erro)) {
      const lista = await modelosDisponiveis(chave);
      if (lista.length) erro += ` Modelos disponíveis para esta chave: ${lista.join(", ")}.`;
    }
    return { erro };
  }
  if (chaveNova) await setEnvValue("GEMINI_API_KEY", chaveNova);
  await setEnvValue("GEMINI_MODELO", modelo);
  if (enviaDados) await setEnvValue("GEMINI_ENVIA_DADOS", "1");
  else await removeEnvValue("GEMINI_ENVIA_DADOS");
  revalidatePath("/configuracoes");
  revalidatePath("/assistente");
  return { ok: `Assistente ligado com o modelo ${modelo}. ${enviaDados ? "Os resultados das consultas vão para o Gemini escrever a resposta." : "Os dados ficam no servidor: o Gemini recebe só a pergunta e a estrutura das tabelas."}` };
}

export async function desligarAssistenteAction(): Promise<EstadoAssistente> {
  await requireRole("SUPER");
  await removeEnvValue("GEMINI_API_KEY");
  await removeEnvValue("GEMINI_ENVIA_DADOS");
  revalidatePath("/configuracoes");
  revalidatePath("/assistente");
  return { ok: "Assistente desligado e chave apagada do servidor." };
}

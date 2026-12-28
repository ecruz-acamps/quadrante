"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireRole } from "@/lib/auth";
import { hojeSP } from "@/lib/geladeiraRegras";
import { esquemaParaIA } from "@/lib/assistenteSql";
import { executarLeitura } from "@/lib/assistenteBanco";
import { MODELO_PADRAO, perguntar, type RespostaAssistente, type Troca } from "@/lib/assistenteGemini";

let esquemaEmCache: string | null = null;
async function esquema() {
  esquemaEmCache ??= esquemaParaIA(await readFile(path.join(process.cwd(), "prisma", "schema.prisma"), "utf8"));
  return esquemaEmCache;
}

// Pergunta ao assistente (só SUPER). Ele só consulta: a conexão do banco é só leitura.
export async function perguntarAssistente(pergunta: string, historico: Troca[]): Promise<RespostaAssistente> {
  const usuario = await requireRole("SUPER");
  const chave = process.env.GEMINI_API_KEY;
  if (!chave) return { erro: "O assistente não está configurado. Cole a chave do Gemini em Configurações › Assistente (IA).", consultas: [] };
  const texto = String(pergunta ?? "").trim().slice(0, 2000);
  if (!texto) return { erro: "Escreva uma pergunta.", consultas: [] };
  const hist = (Array.isArray(historico) ? historico : [])
    .slice(-5)
    .map((t) => ({ pergunta: String(t?.pergunta ?? "").slice(0, 2000), resposta: String(t?.resposta ?? "").slice(0, 4000) }));
  console.log(`[assistente] usuário ${usuario.id} perguntou (${texto.length} caracteres)`);
  return perguntar({
    pergunta: texto,
    historico: hist,
    chave,
    modelo: process.env.GEMINI_MODELO || MODELO_PADRAO,
    enviarDados: process.env.GEMINI_ENVIA_DADOS === "1",
    esquema: await esquema(),
    hoje: hojeSP(),
    executar: (sql) => executarLeitura(sql),
  });
}

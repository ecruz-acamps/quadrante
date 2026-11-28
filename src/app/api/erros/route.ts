import { avisarDiscord, resumoValido } from "@/lib/alertaDiscord";
import { excedeuLimite, ipDoCliente } from "@/lib/rateLimit";
import { webhookDoCanal } from "@/lib/canaisDiscord";

// Erros do navegador (repassados ao Discord). É público: páginas como o Cerco e a inscrição de servos não têm login.
// Por isso aceita só um resumo pequeno, com limite por IP, e o Discord ainda tem o limite geral por hora.
export async function POST(req: Request) {
  if (!webhookDoCanal("erros")) return new Response(null, { status: 204 });
  if (excedeuLimite(`erros:${await ipDoCliente()}`, 10, 10 * 60 * 1000)) return new Response(null, { status: 429 });
  const texto = await req.text();
  if (texto.length > 8000) return new Response(null, { status: 413 });
  let corpo: unknown;
  try {
    corpo = JSON.parse(texto);
  } catch {
    return new Response(null, { status: 400 });
  }
  const resumo = resumoValido(corpo);
  if (!resumo) return new Response(null, { status: 400 });
  avisarDiscord(resumo, "navegador");
  return new Response(null, { status: 204 });
}

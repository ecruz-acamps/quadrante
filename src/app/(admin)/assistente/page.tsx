import Link from "next/link";
import { requireRole } from "@/lib/auth";
import Assistente from "./Assistente";

// Assistente (IA): perguntas em português sobre o banco, respondidas pelo Gemini com consultas só de leitura.
export default async function AssistentePage() {
  await requireRole("SUPER");
  const ligado = Boolean(process.env.GEMINI_API_KEY);
  const enviaDados = process.env.GEMINI_ENVIA_DADOS === "1";
  return (
    <div className="max-w-4xl">
      <h1 className="page-title mb-2">Assistente (IA)</h1>
      <p className="text-sm text-[var(--ink-soft)]/70 mb-6">
        Pergunte sobre os dados do Quadrante em português. O assistente <strong>só consulta</strong> o banco (nunca altera nada) e mostra as
        consultas que fez. {enviaDados ? "Os resultados das consultas vão para o Gemini escrever a resposta." : "Os dados ficam no servidor: o Gemini recebe só a pergunta e a estrutura das tabelas, e os resultados aparecem nas tabelas abaixo da resposta."}
      </p>
      {ligado ? (
        <Assistente />
      ) : (
        <p className="card p-4 text-sm">
          O assistente ainda não está ligado. Cole a chave do Gemini em{" "}
          <Link href="/configuracoes?aba=assistente" className="btn-link">
            Configurações › Assistente (IA)
          </Link>
          .
        </p>
      )}
    </div>
  );
}

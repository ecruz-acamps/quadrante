import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { perguntasAtivas } from "@/lib/kdDb";
import { LEITORES_CADEZAO, ORIENTACOES_CADEZAO, ORIENTACOES_FINAIS, PUBLICO, TITULO_CADEZAO } from "@/lib/kdRegras";
import KdForm from "./KdForm";

export const metadata: Metadata = { title: "Cadezão", robots: { index: false, follow: false } };

function Moldura({ missao, children }: { missao: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[var(--ink)] p-4 md:p-10">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-6">
          <p className="text-[0.65rem] uppercase tracking-[0.3em] text-[var(--brass-bright)] mb-2">Acampamento São Padre Pio · {missao}</p>
          <h1 className="font-[var(--font-spectral)] text-3xl md:text-4xl text-[var(--paper)]">{TITULO_CADEZAO}</h1>
        </div>
        {children}
      </div>
    </main>
  );
}

// formulário público do Cadezão: o servo se identifica (nome + 4 últimos dígitos do celular) e responde
export default async function CadezaoPublicoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const missao = await db.missao.findUnique({ where: { kdSlug: slug }, select: { id: true, nome: true, kdAberto: true } });
  if (!missao) notFound();
  if (!missao.kdAberto) {
    return (
      <Moldura missao={missao.nome}>
        <p className="text-center text-sm text-[var(--paper)]/70">O Cadezão desta missão está fechado.</p>
      </Moldura>
    );
  }
  const perguntas = await perguntasAtivas(db, missao.id, PUBLICO);
  return (
    <Moldura missao={missao.nome}>
      <section className="card p-6 mb-6 text-sm space-y-3 text-[var(--ink)]">
        <h2 className="font-medium uppercase tracking-wide text-xs text-[var(--ink-soft)]">Orientações</h2>
        {ORIENTACOES_CADEZAO.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <ul className="list-disc pl-5 space-y-1">
          {LEITORES_CADEZAO.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {ORIENTACOES_FINAIS.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>
      <KdForm missaoId={missao.id} missaoNome={missao.nome} perguntas={perguntas} />
    </Moldura>
  );
}

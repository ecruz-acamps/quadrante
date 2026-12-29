import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { corDaTribo, lerSetores } from "@/lib/cadeLideres";
import CadeLideresForm from "./CadeLideresForm";

export const metadata: Metadata = { title: "Cade dos líderes", robots: { index: false, follow: false } };

// formulário público do Cade dos líderes: um link por tribo, o quarteto preenche junto e pode voltar para corrigir
export default async function CadeLideresPublicoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tribo = await db.tribo.findUnique({
    where: { cadeSlug: slug },
    select: {
      nome: true,
      cor: true,
      missao: { select: { nome: true, cadeLideresAberto: true } },
      lideres: { select: { servo: { select: { pessoa: { select: { nome: true } } } } } },
      neocampistas: {
        select: { id: true, nome: true, avaliacaoLider: { select: { posEncontros: true, comunidade: true, setores: true, observacao: true } } },
        orderBy: { nome: "asc" },
      },
    },
  });
  if (!tribo) notFound();
  const lideres = tribo.lideres.map((l) => l.servo.pessoa.nome.split(" ")[0]);

  return (
    <main className="min-h-screen bg-[var(--ink)] p-3 md:p-10">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-6">
          <p className="text-[0.65rem] uppercase tracking-[0.3em] text-[var(--brass-bright)] mb-2">{tribo.missao.nome}</p>
          <h1 className="font-[var(--font-spectral)] text-3xl md:text-4xl text-[var(--paper)]">Cade dos líderes</h1>
          <p className="mt-3 inline-flex items-center gap-2 text-[var(--paper)]">
            {tribo.cor && <span className="inline-block h-4 w-4 rounded-full border border-white/40" style={{ background: tribo.cor }} />}
            Tribo {corDaTribo(tribo.nome)}
          </p>
          {lideres.length > 0 && <p className="text-sm text-[var(--paper)]/70 mt-1">Líderes: {lideres.join(", ")}</p>}
        </div>
        {!tribo.missao.cadeLideresAberto ? (
          <p className="text-center text-sm text-[var(--paper)]/70">O Cade dos líderes desta missão está fechado.</p>
        ) : tribo.neocampistas.length === 0 ? (
          <p className="text-center text-sm text-[var(--paper)]/70">Esta tribo não tem campistas.</p>
        ) : (
          <CadeLideresForm
            slug={slug}
            campistas={tribo.neocampistas.map((n) => ({
              id: n.id,
              nome: n.nome,
              posEncontros: n.avaliacaoLider?.posEncontros ?? null,
              comunidade: n.avaliacaoLider?.comunidade ?? null,
              setores: lerSetores(n.avaliacaoLider?.setores),
              observacao: n.avaliacaoLider?.observacao ?? "",
            }))}
          />
        )}
      </div>
    </main>
  );
}

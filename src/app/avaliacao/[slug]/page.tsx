import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { perguntasAtivas } from "@/lib/kdDb";
import { AVISO_CONFIDENCIAL } from "@/lib/kdRegras";
import KdForm from "./KdForm";

export const metadata: Metadata = { title: "KD", robots: { index: false, follow: false } };

function Moldura({ missao, children }: { missao: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[var(--ink)] p-4 md:p-10">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-6">
          <p className="text-[0.65rem] uppercase tracking-[0.3em] text-[var(--brass-bright)] mb-2">{missao}</p>
          <h1 className="font-[var(--font-spectral)] text-4xl text-[var(--paper)]">KD</h1>
        </div>
        {children}
      </div>
    </main>
  );
}

// formulário público do KD: o servo se identifica (nome + 4 últimos dígitos do celular) e responde o KD do seu público
export default async function KdPublicoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const missao = await db.missao.findUnique({ where: { kdSlug: slug }, select: { id: true, nome: true, kdAberto: true } });
  if (!missao) notFound();
  if (!missao.kdAberto) {
    return (
      <Moldura missao={missao.nome}>
        <p className="text-center text-sm text-[var(--paper)]/70">O KD desta missão está fechado.</p>
      </Moldura>
    );
  }
  const [servos, lideres] = await Promise.all([perguntasAtivas(db, missao.id, "SERVOS"), perguntasAtivas(db, missao.id, "LIDERES")]);
  return (
    <Moldura missao={missao.nome}>
      <p className="text-sm text-[var(--paper)]/80 text-center max-w-md mx-auto mb-6">
        A missão terminou e queremos ouvir você: o que foi bom e o que pode melhorar. {AVISO_CONFIDENCIAL}
      </p>
      <KdForm missaoId={missao.id} perguntas={{ SERVOS: servos, LIDERES: lideres }} />
    </Moldura>
  );
}

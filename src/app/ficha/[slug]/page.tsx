import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import FichaOnlineForm from "./FichaOnlineForm";

export const metadata = { title: "Ficha de inscrição", robots: { index: false, follow: false } };

export default async function FichaOnlinePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const missao = await db.missao.findUnique({ where: { cercoSlug: slug } });
  if (!missao) notFound();
  // ficha online feita no app dos núcleos: o cartão impresso pode ter o endereço antigo; manda para o app
  const app = (process.env.NUCLEOS_APP_URL ?? "").replace(/\/+$/, "");
  if (missao.fichaOnlineNoApp && /^https?:\/\//.test(app)) redirect(`${app}/ficha/${encodeURIComponent(slug)}`);

  return (
    <main className="min-h-screen bg-[var(--ink)] p-4 md:p-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center">
          <p className="mb-2 text-[0.65rem] uppercase tracking-[0.3em] text-[var(--brass-bright)]">Acampamento São Padre Pio</p>
          <h1 className="font-[var(--font-spectral)] text-3xl text-[var(--paper)] md:text-4xl">{missao.nome}</h1>
          <p className="mt-2 text-sm text-[var(--paper)]/70">Ficha de inscrição</p>
        </div>
        {missao.fichaOnlineNoApp ? (
          <p className="text-center text-sm text-[var(--paper)]/70">A ficha online desta missão mudou de endereço. Fale com o seu núcleo.</p>
        ) : missao.fichaOnlinePublicada ? (
          <FichaOnlineForm
            missao={{
              id: missao.id,
              nome: missao.nome,
              tipo: missao.tipo,
              valor: missao.valorCampista,
              pixChave: missao.pixChave,
              contato: missao.contatoFinanceiro,
            }}
          />
        ) : (
          <p className="text-center text-sm text-[var(--paper)]/70">A ficha online está fechada no momento. Fale com o seu núcleo.</p>
        )}
      </div>
    </main>
  );
}

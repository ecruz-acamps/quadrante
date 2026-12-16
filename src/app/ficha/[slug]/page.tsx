import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";

export const metadata = { title: "Ficha de inscrição", robots: { index: false, follow: false } };

// A ficha online é feita no app dos núcleos. O cartão impresso pode ter o endereço antigo (daqui): manda para o app.
export default async function FichaOnlinePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const missao = await db.missao.findUnique({ where: { cercoSlug: slug } });
  if (!missao) notFound();
  const app = (process.env.NUCLEOS_APP_URL ?? "").replace(/\/+$/, "");
  if (/^https?:\/\//.test(app)) redirect(`${app}/ficha/${encodeURIComponent(slug)}`);

  return (
    <main className="min-h-screen bg-[var(--ink)] p-4 md:p-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center">
          <p className="mb-2 text-[0.65rem] uppercase tracking-[0.3em] text-[var(--brass-bright)]">Acampamento São Padre Pio</p>
          <h1 className="font-[var(--font-spectral)] text-3xl text-[var(--paper)] md:text-4xl">{missao.nome}</h1>
          <p className="mt-2 text-sm text-[var(--paper)]/70">Ficha de inscrição</p>
        </div>
        <p className="text-center text-sm text-[var(--paper)]/70">A ficha online mudou de endereço. Fale com o seu núcleo.</p>
      </div>
    </main>
  );
}

import { getMissaoAtiva, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { linkFichaOnline } from "@/lib/fichaOnline";
import { formatarContraSenha, numeroFicha } from "@/lib/fichaOnlineRegras";
import BotaoImprimir from "./BotaoImprimir";

// cartões para recortar e entregar: nº da ficha, contra-senha e o endereço da ficha online
export default async function ImprimirContraSenhas({ searchParams }: { searchParams: Promise<{ nucleo?: string }> }) {
  await requireRole("SUPER");
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;
  const { nucleo } = await searchParams;
  const fichas = await db.fichaOnline.findMany({
    where: { missaoId: missao.id, status: { not: "CONFIRMADA" }, ...(nucleo ? { nucleo } : {}) },
    orderBy: { numero: "asc" },
  });
  const link = await linkFichaOnline(missao.cercoSlug);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="page-title">Contra-senhas para imprimir{nucleo ? ` — ${nucleo}` : ""}</h1>
        <BotaoImprimir />
      </div>
      {fichas.length === 0 && <p className="text-[var(--ink-soft)]/70">Nenhuma contra-senha para imprimir.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2 print:gap-2">
        {fichas.map((f) => (
          <div key={f.id} className="break-inside-avoid rounded-lg border-2 border-dashed border-slate-400 bg-white p-4 text-slate-900">
            <p className="text-[0.6rem] uppercase tracking-[0.25em] text-slate-500">Acampamento São Padre Pio · {missao.nome}</p>
            <p className="mt-1 text-sm font-semibold">Ficha de inscrição online</p>
            <div className="mt-2 flex items-baseline justify-between gap-3">
              <span className="text-sm">
                Nº da ficha: <strong className="font-mono text-lg">{numeroFicha(f.numero)}</strong>
              </span>
              <span className="text-sm">
                Contra-senha: <strong className="font-mono text-lg tracking-widest">{formatarContraSenha(f.contraSenha)}</strong>
              </span>
            </div>
            <p className="mt-2 break-all text-xs">
              Preencha em: <strong>{link}</strong>
            </p>
            {f.nucleo && <p className="mt-1 text-[0.65rem] text-slate-500">Núcleo: {f.nucleo}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

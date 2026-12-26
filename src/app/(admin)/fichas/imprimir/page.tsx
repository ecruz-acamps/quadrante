import Link from "next/link";
import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { SEXOS, lerSexo, separarPorSexo } from "@/lib/fichasPorSexo";
import BotaoImprimir from "../../evangelizacao/imprimir/BotaoImprimir";

// Nomes dos neocampistas em ordem alfabética, masculino e feminino em folhas separadas (?sexo= imprime só um).
// Fichas sem sexo informado saem numa folha à parte, para ninguém ficar de fora.
export default async function ImprimirNomesPage({ searchParams }: { searchParams: Promise<{ sexo?: string }> }) {
  await requireUser();
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;
  const sexo = lerSexo((await searchParams).sexo);

  const fichas = await db.neocampista.findMany({ where: { missaoId: missao.id }, select: { id: true, numero: true, nome: true, sexo: true } });
  const grupos = separarPorSexo(fichas);
  const secoes = [
    ...SEXOS.filter((s) => !sexo || s.valor === sexo).map((s) => ({ titulo: s.rotulo, fichas: grupos[s.valor] })),
    ...(!sexo && grupos.semSexo.length ? [{ titulo: "Sem sexo informado na ficha", fichas: grupos.semSexo }] : []),
  ];

  return (
    <div>
      {/* esconde o menu lateral e o cabeçalho do painel na impressão */}
      <style>{`@media print { aside, header, nav { display: none !important; } main { padding: 0 !important; overflow: visible !important; } }`}</style>
      <div className="mb-6 flex flex-wrap items-center gap-4 print:hidden">
        <BotaoImprimir />
        <span className="flex gap-3 text-sm">
          <Link href="/fichas/imprimir" className={sexo ? "btn-link" : "font-medium"}>
            Masculino e feminino
          </Link>
          {SEXOS.map((s) => (
            <Link key={s.valor} href={`/fichas/imprimir?sexo=${s.valor}`} className={sexo === s.valor ? "font-medium" : "btn-link"}>
              Só {s.rotulo.toLowerCase()}
            </Link>
          ))}
        </span>
        <Link href={`/fichas${sexo ? `?sexo=${sexo}` : ""}`} className="btn-link text-sm">
          ← Fichas
        </Link>
      </div>

      {secoes.map((s) => (
        <section key={s.titulo} style={{ breakAfter: "page", pageBreakAfter: "always" }} className="mb-10">
          <h1 className="text-2xl font-semibold">
            {s.titulo} <span className="text-base font-normal">({s.fichas.length})</span>
          </h1>
          <p className="text-sm mb-4">{missao.nome}: neocampistas em ordem alfabética</p>
          {s.fichas.length === 0 ? (
            <p className="text-sm">Nenhuma ficha.</p>
          ) : (
            <ol className="text-sm" style={{ columns: 2, columnGap: "2.5rem" }}>
              {s.fichas.map((f, i) => (
                <li key={f.id} className="flex gap-2 border-b border-black/10 py-1" style={{ breakInside: "avoid" }}>
                  <span className="w-7 shrink-0 text-right tabular-nums">{i + 1}.</span>
                  <span className="flex-1">{f.nome}</span>
                  <span className="shrink-0 tabular-nums text-black/60">nº {f.numero}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
    </div>
  );
}

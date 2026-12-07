import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dataBR, geladeiraVale, hojeSP, podeColocarNaGeladeira } from "@/lib/geladeiraRegras";

// Geladeira: quem está sem poder servir e até quando (SUPER e ADMIN). Colocar e tirar ficam na ficha da pessoa.
export default async function GeladeiraPage() {
  const usuario = await requireUser();
  if (!podeColocarNaGeladeira(usuario.role)) redirect("/");
  const hoje = hojeSP();
  const registros = await db.geladeiraPessoa.findMany({
    orderBy: [{ colocadaEm: "desc" }],
    include: { pessoa: { select: { id: true, nome: true } } },
    take: 300,
  });
  const ativas = registros.filter((g) => geladeiraVale(g, hoje)).sort((a, b) => a.ate.localeCompare(b.ate));
  const encerradas = registros.filter((g) => !geladeiraVale(g, hoje));

  return (
    <div className="max-w-4xl">
      <h1 className="page-title mb-2">🧊 Geladeira</h1>
      <p className="text-sm text-[var(--ink-soft)]/80 mb-6">
        Servos que ficam um tempo sem poder servir. Até a data final, adicionar a pessoa como servo em qualquer missão pede o
        código de liberação do Discord. Para colocar alguém, abra a ficha dele em <Link href="/pessoas" className="underline">Pessoas</Link>{" "}
        (ou clique no nome no Quadrante de servos). Só o SUPER tira antes do prazo.
      </p>

      <div className="card overflow-hidden mb-8">
        <div className="qd-card-head">Na geladeira agora ({ativas.length})</div>
        {ativas.length === 0 ? (
          <p className="p-4 text-sm text-[var(--ink-soft)]/60">Ninguém na geladeira.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="qd-thead">
                <tr>
                  <th className="text-left px-4 py-2">Nome</th>
                  <th className="text-left px-4 py-2">Até</th>
                  <th className="text-left px-4 py-2">Motivo</th>
                  <th className="text-left px-4 py-2">Solicitado por</th>
                  <th className="text-left px-4 py-2">Colocada por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {ativas.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2">
                      <Link href={`/pessoas/${g.pessoa.id}#geladeira`} className="font-medium text-[var(--ink)] hover:underline">
                        {g.pessoa.nome}
                      </Link>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{dataBR(g.ate)}</td>
                    <td className="px-4 py-2 max-w-md">{g.motivo}</td>
                    <td className="px-4 py-2">{g.solicitadoPor ?? <span className="text-[var(--ink-soft)]/50">—</span>}</td>
                    <td className="px-4 py-2 text-xs text-[var(--ink-soft)]/80 whitespace-nowrap">
                      {g.colocadaPor}
                      <span className="block">{g.colocadaEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {encerradas.length > 0 && (
        <details className="card p-4 text-sm">
          <summary className="cursor-pointer font-medium text-[var(--ink)]">Já saíram ({encerradas.length})</summary>
          <ul className="mt-3 space-y-1 text-[var(--ink-soft)]">
            {encerradas.map((g) => (
              <li key={g.id}>
                <Link href={`/pessoas/${g.pessoa.id}#geladeira`} className="underline">
                  {g.pessoa.nome}
                </Link>{" "}
                · até {dataBR(g.ate)} · {g.motivo} ·{g.solicitadoPor ? ` solicitado por ${g.solicitadoPor} ·` : ""}{" "}
                {g.retiradaEm ? `tirada por ${g.retiradaPor} em ${g.retiradaEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : "terminou no prazo"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

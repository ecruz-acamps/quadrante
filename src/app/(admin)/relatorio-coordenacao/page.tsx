import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ordenarSetores, TIPOS_MISSAO } from "@/lib/constants";
import { FUNCOES_COORDENACAO, rotuloFuncao, SETOR_COORDENACAO_MISSAO, type LinhaRelatorio } from "@/lib/relatorioCoordenacao";
import { carregarRelatorioCoordenacao, filtrosDe } from "@/lib/relatorioCoordenacaoDados";

const TIPO_ROTULO: Record<string, string> = { MIRIM: "Mirim", FAC: "FAC", JUVENIL: "Juvenil", SENIOR: "Sênior", CASAIS: "Casais" };

function Tabela({ titulo, linhas, comSetor }: { titulo: string; linhas: LinhaRelatorio[]; comSetor: boolean }) {
  return (
    <div className="card overflow-hidden mb-8">
      <div className="qd-card-head">
        {titulo} ({linhas.length} {linhas.length === 1 ? "pessoa" : "pessoas"})
      </div>
      {linhas.length === 0 ? (
        <p className="p-4 text-sm text-[var(--ink-soft)]/60">Ninguém encontrado com estes filtros.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="qd-thead">
              <tr>
                <th className="text-left px-4 py-2">Nome</th>
                <th className="text-right px-4 py-2">Vezes</th>
                <th className="text-right px-4 py-2 whitespace-nowrap">Coord. · Aux. · Apoio</th>
                <th className="text-left px-4 py-2">Missões</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {linhas.map((l) => (
                <tr key={l.pessoaId} className="align-top">
                  <td className="px-4 py-2">
                    <Link href={`/pessoas/${l.pessoaId}`} className="font-medium text-[var(--ink)] hover:underline">
                      {l.nome}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-right font-[var(--font-plex-mono)]">{l.total}</td>
                  <td className="px-4 py-2 text-right font-[var(--font-plex-mono)] whitespace-nowrap">
                    {l.porFuncao.COORDENADOR} · {l.porFuncao.AUXILIAR} · {l.porFuncao.APOIO}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {l.vezes.map((v, i) => (
                        <span key={i} className="rounded-full bg-[#eef1f8] px-2 py-0.5 text-xs text-[var(--ink)] whitespace-nowrap">
                          {v.missaoNome}
                          {comSetor ? ` · ${v.setor}` : ""} · <strong>{rotuloFuncao(v.funcao)}</strong>
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Quem já foi coordenador, auxiliar ou apoio da missão e dos setores, em todas as missões (SUPER e ADMIN)
export default async function RelatorioCoordenacaoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") redirect("/");
  const sp = await searchParams;
  const f = filtrosDe(sp);
  const [r, setores] = await Promise.all([carregarRelatorioCoordenacao(f), db.servo
      .findMany({ where: { funcao: { in: [...FUNCOES_COORDENACAO] } }, distinct: ["setor"], select: { setor: true } })
      .then((l) => ordenarSetores(l.map((x) => ({ nome: x.setor }))))]);
  const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h1 className="page-title">Relatório de coordenação</h1>
        <a href={`/relatorio-coordenacao/exportar${params ? `?${params}` : ""}`} className="qd-btn qd-btn-ghost text-sm">
          Exportar Excel
        </a>
      </div>
      <p className="text-sm text-[var(--ink-soft)]/80 mb-4">
        Quem já foi <strong>coordenador, auxiliar ou apoio</strong> da missão (setor {SETOR_COORDENACAO_MISSAO}) e dos setores, em{" "}
        <strong>todas as missões já cadastradas</strong> (de qualquer tipo e ano, não só a vigente). Conta só quem serviu de fato (não entram quem disse não ou desistiu).
      </p>

      <form className="card p-4 mb-6 flex flex-wrap items-end gap-3 text-sm">
        <label>
          Tipo de missão
          <select name="tipo" defaultValue={f.tipo ?? ""} className="input mt-1 py-1.5">
            <option value="">Todos</option>
            {TIPOS_MISSAO.map((t) => (
              <option key={t} value={t}>
                {TIPO_ROTULO[t] ?? t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Setor
          <select name="setor" defaultValue={f.setor ?? ""} className="input mt-1 py-1.5">
            <option value="">Todos</option>
            {setores.map((s) => (
              <option key={s.nome} value={s.nome}>
                {s.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Função
          <select name="funcao" defaultValue={f.funcao ?? ""} className="input mt-1 py-1.5">
            <option value="">Coordenador, auxiliar e apoio</option>
            {FUNCOES_COORDENACAO.map((fn) => (
              <option key={fn} value={fn}>
                {rotuloFuncao(fn)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex-1 min-w-[12rem]">
          Nome
          <input name="q" defaultValue={f.q ?? ""} placeholder="Buscar por nome" className="input mt-1 py-1.5" />
        </label>
        <button className="btn-primary px-4 py-2">Filtrar</button>
        {params && (
          <Link href="/relatorio-coordenacao" className="btn-link">
            Limpar
          </Link>
        )}
      </form>

      <Tabela titulo="Coordenação da missão" linhas={r.missao} comSetor={false} />
      <Tabela titulo="Coordenação de setores" linhas={r.setores} comSetor />
    </div>
  );
}

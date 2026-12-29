import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { lerSetores, resumoAvaliacao } from "@/lib/cadeLideres";
import { TIPOS_MISSAO } from "@/lib/constants";
import { edicaoDe } from "@/lib/missoes";
import { nuncaServiram, type SituacaoNuncaServiu } from "@/lib/nuncaServiram";
import { geladeirasAtivas } from "@/lib/geladeira";
import { bloqueiosDe } from "@/lib/bloqueio";
import { dataBR } from "@/lib/geladeiraRegras";
import { linkWhatsapp } from "@/lib/chamado";
import { normalizarBusca } from "@/lib/busca";

// Quem foi campista e nunca serviu, separado pelo acampamento em que foi campista (Sênior por padrão). Serve para
// achar gente para chamar: "nunca chamados" e os que foram chamados mas não chegaram a servir (recusou/desistiu, ou
// estão servindo agora numa missão que ainda não foi encerrada).
const FILTROS = [
  { id: "todos", nome: "Todos" },
  { id: "nunca-chamados", nome: "Nunca chamados" },
  { id: "chamados", nome: "Chamados, mas não serviram" },
] as const;

export default async function NuncaServiramPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; filtro?: string; q?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const tipo = TIPOS_MISSAO.includes(sp.tipo ?? "") ? sp.tipo! : "SENIOR";
  const filtro = FILTROS.find((f) => f.id === sp.filtro)?.id ?? "todos";
  const termo = (sp.q ?? "").trim();

  const [fichas, pessoas] = await Promise.all([
    db.neocampista.findMany({
      where: { missao: { tipo } },
      select: {
        id: true,
        numero: true,
        nome: true,
        cpf: true,
        celular: true,
        nucleo: true,
        cidade: true,
        missao: { select: { id: true, nome: true, encerradaEm: true } },
        tribo: { select: { nome: true } },
        avaliacaoLider: { select: { posEncontros: true, comunidade: true, setores: true, observacao: true } },
      },
      orderBy: { nome: "asc" },
    }),
    db.pessoa.findMany({
      select: {
        id: true,
        nome: true,
        cpf: true,
        celular: true,
        servos: { select: { status: true, missao: { select: { nome: true, encerradaEm: true } } } },
      },
    }),
  ]);

  const busca = normalizarBusca(termo);
  const todos = nuncaServiram(fichas, pessoas).filter(
    (r) =>
      (filtro === "todos" || (filtro === "nunca-chamados") === (r.situacao.tipo === "NUNCA_CHAMADO")) &&
      (!busca || normalizarBusca(r.ficha.nome).includes(busca) || normalizarBusca(r.ficha.nucleo).includes(busca)),
  );
  const pessoaIds = [...new Set(todos.flatMap((r) => (r.pessoa ? [r.pessoa.id] : [])))];
  const [naGeladeira, bloqueados] = await Promise.all([geladeirasAtivas(pessoaIds), bloqueiosDe(pessoaIds)]);

  // um grupo por acampamento, da edição mais nova para a mais antiga
  const grupos = new Map<number, { missao: (typeof fichas)[number]["missao"]; linhas: typeof todos }>();
  for (const r of todos) {
    const g = grupos.get(r.ficha.missao.id) ?? { missao: r.ficha.missao, linhas: [] };
    g.linhas.push(r);
    grupos.set(r.ficha.missao.id, g);
  }
  const lista = [...grupos.values()].sort((a, b) => edicaoDe(b.missao.nome) - edicaoDe(a.missao.nome) || b.missao.id - a.missao.id);

  const href = (mudar: Record<string, string>) => {
    const p = new URLSearchParams({ tipo, filtro, ...(termo ? { q: termo } : {}), ...mudar });
    if (p.get("tipo") === "SENIOR") p.delete("tipo");
    if (p.get("filtro") === "todos") p.delete("filtro");
    return `/nunca-serviram${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="max-w-5xl">
      <h1 className="page-title mb-2">Nunca serviram</h1>
      <p className="text-sm text-[var(--ink-soft)]/70 mb-6">
        Quem foi campista e nunca serviu (serviu = ficou como servo até a missão ser encerrada), separado pelo acampamento em
        que foi campista. A pessoa da ficha é achada pelo CPF ou, sem CPF, pelo nome.
      </p>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mb-4 text-sm">
        <nav aria-label="Tipo de acampamento" className="flex flex-wrap gap-1">
          {TIPOS_MISSAO.map((t) => (
            <Link
              key={t}
              href={href({ tipo: t })}
              aria-current={t === tipo ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-xs ${t === tipo ? "border-[var(--sky)] bg-[var(--sky)]/10 font-medium text-[var(--ink)]" : "border-[var(--line)] text-[var(--ink-soft)]/80 hover:text-[var(--ink)]"}`}
            >
              {t}
            </Link>
          ))}
        </nav>
        <nav aria-label="Situação" className="flex flex-wrap gap-1">
          {FILTROS.map((f) => (
            <Link
              key={f.id}
              href={href({ filtro: f.id })}
              aria-current={f.id === filtro ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-xs ${f.id === filtro ? "border-[var(--sky)] bg-[var(--sky)]/10 font-medium text-[var(--ink)]" : "border-[var(--line)] text-[var(--ink-soft)]/80 hover:text-[var(--ink)]"}`}
            >
              {f.nome}
            </Link>
          ))}
        </nav>
      </div>

      <form className="flex flex-wrap gap-3 mb-6">
        {tipo !== "SENIOR" && <input type="hidden" name="tipo" value={tipo} />}
        {filtro !== "todos" && <input type="hidden" name="filtro" value={filtro} />}
        <input name="q" defaultValue={termo} placeholder="Buscar por nome ou núcleo" className="input text-sm w-full sm:w-72" />
        <button className="btn-primary px-4 py-2 text-sm">Buscar</button>
        {termo && (
          <Link href={href({ q: "" })} className="btn-link text-sm self-center">
            Limpar
          </Link>
        )}
      </form>

      <p className="text-sm text-[var(--ink)] mb-4">
        <strong>{todos.length}</strong> {todos.length === 1 ? "pessoa" : "pessoas"} em {lista.length}{" "}
        {lista.length === 1 ? "acampamento" : "acampamentos"}.
      </p>

      {lista.length === 0 && <p className="text-sm text-[var(--ink-soft)]/60">Ninguém encontrado.</p>}

      <div className="space-y-3">
        {lista.map((g, i) => (
          <details key={g.missao.id} open={i === 0 || Boolean(termo)} className="card overflow-hidden">
            <summary className="cursor-pointer px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--paper)]">
              {g.missao.nome} <span className="font-normal text-[var(--ink-soft)]/70">· {g.linhas.length}</span>
              {!g.missao.encerradaEm && (
                <span className="ml-2 text-xs font-normal text-[var(--ink-soft)]/70">(missão ainda não encerrada: ainda não podem servir)</span>
              )}
            </summary>
            <div className="overflow-x-auto border-t border-[var(--line)]">
              <table className="w-full text-sm">
                <thead className="qd-thead">
                  <tr>
                    <th className="text-left px-4 py-2">Nome</th>
                    <th className="text-left px-4 py-2">Núcleo</th>
                    <th className="text-left px-4 py-2">Celular</th>
                    <th className="text-left px-4 py-2">Tribo</th>
                    <th className="text-left px-4 py-2">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {g.linhas.map(({ ficha, pessoa, situacao }) => {
                    const celular = pessoa?.celular || ficha.celular;
                    const wa = linkWhatsapp(celular);
                    return (
                      <tr key={ficha.id}>
                        <td className="px-4 py-2">
                          {pessoa ? (
                            <Link href={`/pessoas/${pessoa.id}`} className="font-medium text-[var(--ink)] hover:text-[var(--sky)] hover:underline">
                              {ficha.nome}
                            </Link>
                          ) : (
                            <span className="font-medium">{ficha.nome}</span>
                          )}
                          {pessoa && bloqueados.has(pessoa.id) && (
                            <span className="ml-2 whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-[0.65rem] font-semibold text-red-800">⛔ bloqueado</span>
                          )}
                          {pessoa && naGeladeira.has(pessoa.id) && (
                            <span className="ml-2 whitespace-nowrap rounded-full bg-sky-100 px-2 py-0.5 text-[0.65rem] font-semibold text-sky-900">
                              🧊 até {dataBR(naGeladeira.get(pessoa.id)!.ate)}
                            </span>
                          )}
                          {ficha.cidade && <span className="block text-xs text-[var(--ink-soft)]/60">{ficha.cidade}</span>}
                          {ficha.avaliacaoLider && <CadeLideres a={ficha.avaliacaoLider} />}
                        </td>
                        <td className="px-4 py-2">{ficha.nucleo}</td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          {wa ? (
                            <a href={wa} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--sky)] hover:underline" title="Abrir conversa no WhatsApp">
                              {celular}
                            </a>
                          ) : (
                            celular || "—"
                          )}
                        </td>
                        <td className="px-4 py-2">{ficha.tribo?.nome.replace(/^TRIBO\s+/i, "") ?? "—"}</td>
                        <td className="px-4 py-2 text-xs">
                          <Situacao s={situacao} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

// o que os líderes da tribo disseram no Cade dos líderes (ajuda a chamar para servir)
function CadeLideres({ a }: { a: { posEncontros: number | null; comunidade: string | null; setores: string; observacao: string | null } }) {
  const setores = lerSetores(a.setores);
  const resumo = resumoAvaliacao({ posEncontros: a.posEncontros, comunidade: a.comunidade, setores: [] });
  return (
    <span className="mt-1 block text-xs" title="Cade dos líderes">
      {setores.length > 0 && (
        <span className="mr-1 inline-flex flex-wrap gap-1">
          {setores.map((s) => (
            <span key={s} className="rounded-full bg-[var(--sky)]/10 px-2 py-0.5 text-[0.65rem] font-medium text-[var(--ink)]">
              {s}
            </span>
          ))}
        </span>
      )}
      {resumo && <span className="text-[var(--ink-soft)]/70">{resumo}</span>}
      {a.observacao && <span className="block italic text-[var(--ink-soft)]/70">“{a.observacao}”</span>}
    </span>
  );
}

function Situacao({ s }: { s: SituacaoNuncaServiu }) {
  if (s.tipo === "NUNCA_CHAMADO") return <span className="text-[var(--ink-soft)]/70">Nunca chamado(a)</span>;
  return (
    <span className="space-y-0.5">
      {s.servindoAgora.length > 0 && <span className="block text-green-700">Servindo agora: {s.servindoAgora.join(", ")}</span>}
      {s.recusou.length > 0 && <span className="block text-[var(--signal)]">Recusou: {s.recusou.join(", ")}</span>}
      {s.desistiu.length > 0 && <span className="block text-[var(--signal)]">Desistiu: {s.desistiu.join(", ")}</span>}
    </span>
  );
}

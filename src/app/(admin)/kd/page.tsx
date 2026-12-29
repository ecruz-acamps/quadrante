import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, getMissaoAtiva } from "@/lib/auth";
import { db } from "@/lib/db";
import { perguntasAtivas } from "@/lib/kdDb";
import { lerRespostas } from "@/lib/servirRespostas";
import { AVISO_CONFIDENCIAL, MIN_RESPOSTAS_SETOR, PUBLICOS, lerPublico, publicoDoSetor, resumirKd, type ResumoPergunta } from "@/lib/kdRegras";
import { ordenarSetores } from "@/lib/constants";
import KdControle from "./KdControle";
import IdentificarResposta from "./IdentificarResposta";
import CobrarWhatsapp from "./CobrarWhatsapp";
import EditorKd from "./EditorKd";

// KD da missão ativa: abrir/fechar, quem já respondeu e quem falta, resultados sem nome e as perguntas da missão.
// SUPER e coordenador de missão; só o SUPER identifica quem escreveu uma resposta (com motivo registrado).
const VISTAS = [
  { id: "resultados", nome: "Resultados" },
  { id: "faltam", nome: "Quem falta" },
  { id: "perguntas", nome: "Perguntas desta missão" },
] as const;

function Barras({ p, total }: { p: Extract<ResumoPergunta, { tipo: "CONTAGEM" | "NUMERO" }>; total: number }) {
  const max = Math.max(1, ...p.contagem.map((c) => c.qtd));
  return (
    <ul className="space-y-1 mt-2">
      {p.contagem.map((c) => (
        <li key={c.opcao} className="grid grid-cols-[minmax(4rem,12rem)_1fr_auto] items-center gap-2 text-sm">
          <span className="truncate" title={c.opcao}>
            {c.opcao}
          </span>
          <span className="h-3 rounded bg-[var(--line)]/60 overflow-hidden">
            <span className="block h-full bg-[var(--sky)]" style={{ width: `${(c.qtd / max) * 100}%` }} />
          </span>
          <span className="tabular-nums text-xs text-[var(--ink-soft)]">
            {c.qtd} ({total ? Math.round((c.qtd / total) * 100) : 0}%)
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function KdPage({ searchParams }: { searchParams: Promise<{ ver?: string; publico?: string }> }) {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") redirect("/");
  const missao = await getMissaoAtiva();
  if (!missao) return <p className="text-sm">Selecione uma missão.</p>;
  const sp = await searchParams;
  const ver = VISTAS.find((v) => v.id === sp.ver)?.id ?? "resultados";
  const publico = lerPublico(sp.publico);
  const isSuper = usuario.role === "SUPER";

  const [servos, respostas, setores] = await Promise.all([
    db.servo.findMany({
      where: { missaoId: missao.id, status: "ATIVO" },
      select: { id: true, setor: true, pessoa: { select: { nome: true, celular: true } }, kdResposta: { select: { id: true } } },
    }),
    db.kdResposta.findMany({ where: { missaoId: missao.id }, select: { id: true, publico: true, setor: true, respostas: true } }),
    db.setor.findMany().then(ordenarSetores),
  ]);
  const ordemSetor = new Map(setores.map((s, i) => [s.nome, i]));
  const porSetor = new Map<string, { total: number; responderam: number }>();
  for (const s of servos) {
    const x = porSetor.get(s.setor) ?? { total: 0, responderam: 0 };
    x.total++;
    if (s.kdResposta) x.responderam++;
    porSetor.set(s.setor, x);
  }
  const linhasSetor = [...porSetor.entries()].sort(([a], [b]) => (ordemSetor.get(a) ?? 999) - (ordemSetor.get(b) ?? 999) || a.localeCompare(b));
  const totalServos = servos.length;
  const totalResp = servos.filter((s) => s.kdResposta).length;
  const contar = (pub: string) => ({
    total: servos.filter((s) => publicoDoSetor(s.setor) === pub).length,
    responderam: respostas.filter((r) => r.publico === pub).length,
  });
  const caminho = missao.kdSlug ? `/avaliacao/${missao.kdSlug}` : null;
  const href = (v: string, pub = publico) => `/kd?ver=${v}&publico=${pub}`;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title mb-2">KD · {missao.nome}</h1>
        <p className="text-sm text-[var(--ink-soft)]/80">
          Avaliação que os servos respondem depois da missão. Quem é do setor LÍDERES responde o KD dos líderes; os
          demais, o KD dos servos. Para responder, o servo digita o nome e os 4 últimos números do celular cadastrado
          aqui. O formulário avisa: “{AVISO_CONFIDENCIAL}”
        </p>
      </div>

      <KdControle missaoId={missao.id} missaoNome={missao.nome} aberto={missao.kdAberto} slug={missao.kdSlug} />

      <div className="card p-4">
        <p className="text-sm mb-3">
          <strong>{totalResp}</strong> de {totalServos} servos responderam
          {PUBLICOS.map((p) => {
            const c = contar(p.valor);
            return (
              <span key={p.valor} className="text-[var(--ink-soft)]">
                {" "}· {p.nome}: {c.responderam} de {c.total}
              </span>
            );
          })}
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 text-sm">
          {linhasSetor.map(([setor, x]) => (
            <div key={setor} className="flex justify-between gap-2 border-b border-[var(--line)]/50 py-0.5">
              <span className="truncate">{setor}</span>
              <span className={`tabular-nums ${x.responderam === x.total ? "text-[var(--sky)]" : ""}`}>
                {x.responderam}/{x.total}
              </span>
            </div>
          ))}
        </div>
      </div>

      <nav className="flex flex-wrap gap-x-5 gap-y-1 text-sm border-b border-[var(--line)]">
        {VISTAS.map((v) => (
          <Link
            key={v.id}
            href={href(v.id)}
            aria-current={v.id === ver ? "page" : undefined}
            className={`-mb-px border-b-2 px-1 pb-2 ${v.id === ver ? "border-[var(--sky)] font-medium" : "border-transparent text-[var(--ink-soft)]/70"}`}
          >
            {v.nome}
          </Link>
        ))}
      </nav>

      {ver !== "faltam" && (
        <div className="flex gap-2 text-sm">
          {PUBLICOS.map((p) => (
            <Link
              key={p.valor}
              href={href(ver, p.valor)}
              aria-current={p.valor === publico ? "true" : undefined}
              className={`rounded px-3 py-1 border ${p.valor === publico ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]" : "border-[var(--line)]"}`}
            >
              {p.nome}
            </Link>
          ))}
          {ver === "resultados" && respostas.length > 0 && (
            <a href={`/kd/exportar`} className="btn-link ml-auto px-2 py-1">
              Exportar (Excel)
            </a>
          )}
        </div>
      )}

      {ver === "resultados" && <Resultados missaoId={missao.id} publico={publico} respostas={respostas} isSuper={isSuper} />}

      {ver === "faltam" && (
        <div className="space-y-4">
          {!caminho && <p className="text-sm text-[var(--ink-soft)]">Abra o KD para ter o link e poder cobrar quem falta.</p>}
          {linhasSetor.map(([setor]) => {
            const faltam = servos.filter((s) => s.setor === setor && !s.kdResposta).sort((a, b) => a.pessoa.nome.localeCompare(b.pessoa.nome));
            if (!faltam.length) return null;
            return (
              <div key={setor}>
                <h3 className="font-medium text-sm mb-1">
                  {setor} <span className="text-[var(--ink-soft)] font-normal">· faltam {faltam.length}</span>
                </h3>
                <ul className="card divide-y divide-[var(--line)]/60">
                  {faltam.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                      <span>{s.pessoa.nome}</span>
                      {caminho && <CobrarWhatsapp nome={s.pessoa.nome} celular={s.pessoa.celular} missaoNome={missao.nome} caminho={caminho} />}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {totalServos > 0 && totalResp === totalServos && <p className="text-sm">Todos os servos já responderam.</p>}
        </div>
      )}

      {ver === "perguntas" && (
        <div className="space-y-3">
          <p className="text-sm text-[var(--ink-soft)]/80">
            Valem só para esta missão (a primeira vez, vêm do modelo em Configurações). Excluir uma pergunta só a desativa:
            as respostas que ela já teve continuam nos resultados.
          </p>
          <EditorKd missaoId={missao.id} publico={publico} />
        </div>
      )}

      {isSuper && <Identificacoes missaoId={missao.id} />}
    </div>
  );
}

async function Resultados({
  missaoId,
  publico,
  respostas,
  isSuper,
}: {
  missaoId: number;
  publico: "SERVOS" | "LIDERES";
  respostas: { id: number; publico: string; setor: string; respostas: string }[];
  isSuper: boolean;
}) {
  const doPublico = respostas.filter((r) => r.publico === publico).map((r) => ({ id: r.id, setor: r.setor, respostas: lerRespostas(r.respostas) }));
  if (!doPublico.length) return <p className="text-sm text-[var(--ink-soft)]">Ainda não há respostas neste KD.</p>;
  // perguntas desativadas que já tiveram resposta continuam aparecendo
  const ativas = await perguntasAtivas(db, missaoId, publico);
  const todas = await db.kdPergunta.findMany({ where: { missaoId, publico }, orderBy: [{ ordem: "asc" }, { id: "asc" }] });
  const ids = new Set(doPublico.flatMap((r) => r.respostas.map((x) => x.perguntaId)));
  const perguntas = todas
    .filter((p) => ativas.some((a) => a.id === p.id) || ids.has(p.id))
    .map((p) => ({ id: p.id, titulo: p.titulo, tipo: p.tipo, opcoes: ativas.find((a) => a.id === p.id)?.opcoes ?? [] }));
  const resumo = resumirKd(perguntas, doPublico);

  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--ink-soft)]/70">
        {doPublico.length} respostas. Setores com menos de {MIN_RESPOSTAS_SETOR} respostas aparecem como “setor com poucas
        respostas”, para não entregar quem escreveu.
      </p>
      {resumo.map((p) => (
        <section key={p.id} className="card p-4">
          <h3 className="font-medium text-sm">{p.titulo}</h3>
          <p className="text-xs text-[var(--ink-soft)]/70">
            {p.respostas} respostas{p.tipo === "NUMERO" && p.media != null ? ` · média ${p.media.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}` : ""}
          </p>
          {p.tipo === "TEXTO" ? (
            <ul className="mt-2 space-y-2">
              {p.textos.map((t, i) => (
                <li key={i} className="text-sm border-l-2 border-[var(--line)] pl-3">
                  <p className="whitespace-pre-wrap">{t.texto}</p>
                  <div className="text-xs text-[var(--ink-soft)]/70">
                    {t.setor}
                    {isSuper && (
                      <>
                        {" "}· <IdentificarResposta respostaId={t.respostaId} />
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Barras p={p} total={p.respostas} />
          )}
        </section>
      ))}
    </div>
  );
}

async function Identificacoes({ missaoId }: { missaoId: number }) {
  const ids = await db.kdIdentificacao.findMany({
    where: { resposta: { missaoId } },
    orderBy: { criadaEm: "desc" },
    take: 50,
  });
  if (!ids.length) return null;
  return (
    <section className="card p-4">
      <h3 className="font-medium text-sm mb-2">Identificações feitas nesta missão</h3>
      <p className="text-xs text-[var(--ink-soft)]/70 mb-2">Só o Super vê esta lista. O nome de quem respondeu não aparece aqui.</p>
      <ul className="space-y-1 text-sm">
        {ids.map((i) => (
          <li key={i.id}>
            {i.criadaEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })} · <strong>{i.usuarioNome}</strong>: {i.motivo}
          </li>
        ))}
      </ul>
    </section>
  );
}

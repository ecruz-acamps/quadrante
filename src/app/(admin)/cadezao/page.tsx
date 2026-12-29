import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, getMissaoAtiva } from "@/lib/auth";
import { db } from "@/lib/db";
import { ordenarSetores } from "@/lib/constants";
import { governancaConfigurada } from "@/lib/cadezaoEnvio";
import KdControle from "./KdControle";
import CobrarWhatsapp from "./CobrarWhatsapp";
import EditorKd from "./EditorKd";
import EnvioGovernanca from "./EnvioGovernanca";

// Cadezão da missão ativa (avaliação individual do servo): abrir/fechar, quem respondeu e quem falta, e as perguntas
// da missão. As respostas não aparecem aqui: são entregues ao sistema de Governança, onde só o Presidente, o
// Coordenador da Associação e o superadmin leem. SUPER e coordenador de missão.
const VISTAS = [
  { id: "faltam", nome: "Quem falta" },
  { id: "responderam", nome: "Quem respondeu" },
  { id: "perguntas", nome: "Perguntas desta missão" },
] as const;

export default async function CadezaoPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") redirect("/");
  const missao = await getMissaoAtiva();
  if (!missao) return <p className="text-sm">Selecione uma missão.</p>;
  const { ver: verPedido } = await searchParams;
  const ver = VISTAS.find((v) => v.id === verPedido)?.id ?? "faltam";

  const [servos, setores, pendentes, ultimaFalha] = await Promise.all([
    db.servo.findMany({
      where: { missaoId: missao.id, status: "ATIVO" },
      select: { id: true, setor: true, pessoa: { select: { nome: true, celular: true } }, kdResposta: { select: { criadaEm: true } } },
    }),
    db.setor.findMany().then(ordenarSetores),
    db.kdResposta.count({ where: { missaoId: missao.id, enviadaEm: null } }),
    db.kdResposta.findFirst({ where: { missaoId: missao.id, enviadaEm: null, envioErro: { not: null } }, select: { envioErro: true }, orderBy: { id: "desc" } }),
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
  const totalResp = servos.filter((s) => s.kdResposta).length;
  const caminho = missao.kdSlug ? `/avaliacao/${missao.kdSlug}` : null;
  const lista = (respondeu: boolean, setor: string) =>
    servos.filter((s) => s.setor === setor && !!s.kdResposta === respondeu).sort((a, b) => a.pessoa.nome.localeCompare(b.pessoa.nome));

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title mb-2">Cadezão · {missao.nome}</h1>
        <p className="text-sm text-[var(--ink-soft)]/80">
          Avaliação individual do servo, respondida depois da missão (o mesmo formulário para todos, líderes inclusive). Para
          responder, o servo digita o nome e os 4 últimos números do celular cadastrado aqui. As respostas são{" "}
          <strong>entregues ao sistema de Governança</strong>, onde só o Presidente (Diretor Espiritual), o Coordenador da
          Associação e o superadmin leem; aqui fica só quem respondeu.
        </p>
      </div>

      <KdControle missaoId={missao.id} missaoNome={missao.nome} aberto={missao.kdAberto} slug={missao.kdSlug} />
      <EnvioGovernanca missaoId={missao.id} pendentes={pendentes} erro={ultimaFalha?.envioErro ?? null} configurada={governancaConfigurada()} />

      <div className="card p-4">
        <p className="text-sm mb-3">
          <strong>{totalResp}</strong> de {servos.length} servos responderam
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
            href={`/cadezao?ver=${v.id}`}
            aria-current={v.id === ver ? "page" : undefined}
            className={`-mb-px border-b-2 px-1 pb-2 ${v.id === ver ? "border-[var(--sky)] font-medium" : "border-transparent text-[var(--ink-soft)]/70"}`}
          >
            {v.nome}
          </Link>
        ))}
      </nav>

      {(ver === "faltam" || ver === "responderam") && (
        <div className="space-y-4">
          {ver === "faltam" && !caminho && <p className="text-sm text-[var(--ink-soft)]">Abra o Cadezão para ter o link e poder cobrar quem falta.</p>}
          {linhasSetor.map(([setor]) => {
            const itens = lista(ver === "responderam", setor);
            if (!itens.length) return null;
            return (
              <div key={setor}>
                <h3 className="font-medium text-sm mb-1">
                  {setor}{" "}
                  <span className="text-[var(--ink-soft)] font-normal">
                    · {ver === "faltam" ? "faltam" : "responderam"} {itens.length}
                  </span>
                </h3>
                <ul className="card divide-y divide-[var(--line)]/60">
                  {itens.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                      <span>{s.pessoa.nome}</span>
                      {ver === "faltam" && caminho && <CobrarWhatsapp nome={s.pessoa.nome} celular={s.pessoa.celular} missaoNome={missao.nome} caminho={caminho} />}
                      {ver === "responderam" && s.kdResposta && (
                        <span className="text-xs text-[var(--ink-soft)]/70">
                          {s.kdResposta.criadaEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {ver === "faltam" && servos.length > 0 && totalResp === servos.length && <p className="text-sm">Todos os servos já responderam.</p>}
          {ver === "responderam" && totalResp === 0 && <p className="text-sm text-[var(--ink-soft)]">Ninguém respondeu ainda.</p>}
        </div>
      )}

      {ver === "perguntas" && (
        <div className="space-y-3">
          <p className="text-sm text-[var(--ink-soft)]/80">
            Valem só para esta missão (a primeira vez, vêm do modelo em Configurações › Cadezão). Para separar o tema do texto
            da pergunta, use um travessão: “1. Preparação espiritual — Como você…”.
          </p>
          <EditorKd missaoId={missao.id} />
        </div>
      )}
    </div>
  );
}

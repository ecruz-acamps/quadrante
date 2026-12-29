import { redirect } from "next/navigation";
import { requireUser, getMissaoAtiva } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_POS_ENCONTROS, SETORES_INDICACAO, corDaTribo, lerSetores, nomeComunidade } from "@/lib/cadeLideres";
import { AbrirFechar, CopiarMensagem, LinkDaTribo } from "./CadeLideresControle";

// Cade dos líderes da missão ativa: o quarteto de cada tribo avalia os seus campistas (pós-encontros, comunidade e em
// quais setores poderiam servir) por um link da tribo. SUPER e coordenador de missão.
export default async function CadeLideresPage() {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") redirect("/");
  const missao = await getMissaoAtiva();
  if (!missao) return <p className="text-sm">Selecione uma missão.</p>;

  const tribos = await db.tribo.findMany({
    where: { missaoId: missao.id },
    orderBy: { nome: "asc" },
    select: {
      id: true,
      nome: true,
      cor: true,
      cadeSlug: true,
      lideres: { select: { servo: { select: { pessoa: { select: { nome: true, celular: true } } } } } },
      neocampistas: {
        orderBy: { nome: "asc" },
        select: { id: true, nome: true, avaliacaoLider: { select: { posEncontros: true, comunidade: true, setores: true, observacao: true } } },
      },
    },
  });
  const total = tribos.reduce((s, t) => s + t.neocampistas.length, 0);
  const avaliados = tribos.reduce((s, t) => s + t.neocampistas.filter((n) => n.avaliacaoLider).length, 0);
  // "TRIBO AMARELA" (com o prefixo, como no grupo do WhatsApp)
  const nomeTribo = (nome: string) => `Tribo ${corDaTribo(nome)}`;
  const comLink = missao.cadeLideresAberto
    ? tribos.flatMap((t) => (t.cadeSlug && t.neocampistas.length ? [{ nome: nomeTribo(t.nome), caminho: `/cade/${t.cadeSlug}` }] : []))
    : [];

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="page-title mb-2">Cade dos líderes · {missao.nome}</h1>
        <p className="text-sm text-[var(--ink-soft)]/80">
          Depois do acampamento, o quarteto de líderes de cada tribo avalia os seus campistas: quantos pós-encontros fez, se
          participa da comunidade e em quais setores poderia servir. Cada tribo tem um link próprio, que o quarteto preenche
          junto (quem tem o link preenche; não pede identificação) e pode corrigir enquanto estiver aberto. Os setores indicados
          aparecem em <strong>Nunca serviram</strong>, para ajudar a chamar servos.
        </p>
      </div>

      <div className="card p-4 flex flex-wrap items-center gap-4">
        <p className="text-sm">
          Status:{" "}
          <strong className={missao.cadeLideresAberto ? "text-[var(--sky)]" : "text-[var(--ink-soft)]"}>
            {missao.cadeLideresAberto ? "aberto" : "fechado"}
          </strong>{" "}
          · <strong>{avaliados}</strong> de {total} campistas avaliados
        </p>
        <AbrirFechar missaoId={missao.id} aberto={missao.cadeLideresAberto} />
        {comLink.length > 1 && (
          <CopiarMensagem
            tribos={comLink}
            rotulo={`Copiar mensagem com todas as tribos (${comLink.length})`}
            className="btn-link px-4 py-2 border border-[var(--line)] rounded"
          />
        )}
        {avaliados > 0 && (
          <a href="/cade-lideres/exportar" className="btn-link ml-auto text-sm">
            Exportar (Excel)
          </a>
        )}
      </div>

      {tribos.length === 0 && <p className="text-sm text-[var(--ink-soft)]">Esta missão ainda não tem tribos.</p>}

      {tribos.map((t) => {
        const feitos = t.neocampistas.filter((n) => n.avaliacaoLider).length;
        const cor = corDaTribo(t.nome);
        const lideres = t.lideres.map((l) => l.servo.pessoa);
        return (
          <details key={t.id} className="card overflow-hidden" open={tribos.length <= 2}>
            <summary className="cursor-pointer px-4 py-3 hover:bg-[var(--paper)]">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--ink)]">
                {t.cor && <span className="inline-block h-3 w-3 rounded-full border border-black/10" style={{ background: t.cor }} />}
                Tribo {cor}
              </span>
              <span className={`ml-2 text-sm tabular-nums ${feitos === t.neocampistas.length && feitos > 0 ? "text-[var(--sky)]" : "text-[var(--ink-soft)]"}`}>
                {feitos}/{t.neocampistas.length} avaliados
              </span>
              {lideres.length > 0 && <span className="ml-2 text-xs text-[var(--ink-soft)]/70">· Líderes: {lideres.map((l) => l.nome.split(" ")[0]).join(", ")}</span>}
            </summary>
            <div className="border-t border-[var(--line)] px-4 py-3 space-y-3">
              {t.cadeSlug && missao.cadeLideresAberto ? (
                <LinkDaTribo caminho={`/cade/${t.cadeSlug}`} tribo={cor} nomeTribo={nomeTribo(t.nome)} missaoNome={missao.nome} lideres={lideres} />
              ) : (
                <p className="text-xs text-[var(--ink-soft)]/70">Abra o Cade dos líderes para ter o link desta tribo.</p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="qd-thead">
                    <tr>
                      <th className="text-left px-2 py-1.5">Campista</th>
                      <th className="px-2 py-1.5">Pós-encontros</th>
                      <th className="px-2 py-1.5">Comunidade</th>
                      {SETORES_INDICACAO.map((s) => (
                        <th key={s} className="px-1 py-1.5 font-medium [writing-mode:vertical-rl] rotate-180 text-left">
                          {s}
                        </th>
                      ))}
                      <th className="text-left px-2 py-1.5">Observação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {t.neocampistas.map((n) => {
                      const a = n.avaliacaoLider;
                      const setores = lerSetores(a?.setores);
                      return (
                        <tr key={n.id} className={a ? "" : "text-[var(--ink-soft)]/60"}>
                          <td className="px-2 py-1.5 whitespace-nowrap">{n.nome}</td>
                          <td className="px-2 py-1.5 text-center tabular-nums">{a?.posEncontros != null ? `${a.posEncontros}/${MAX_POS_ENCONTROS}` : "—"}</td>
                          <td className="px-2 py-1.5 text-center">{nomeComunidade(a?.comunidade) ?? "—"}</td>
                          {SETORES_INDICACAO.map((s) => (
                            <td key={s} className="px-1 py-1.5 text-center font-semibold">
                              {setores.includes(s) ? "X" : ""}
                            </td>
                          ))}
                          <td className="px-2 py-1.5">{a?.observacao ?? ""}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}

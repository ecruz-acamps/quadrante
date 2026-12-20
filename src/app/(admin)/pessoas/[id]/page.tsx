import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { edicaoDe } from "@/lib/missoes";
import { ROTULO_SITUACAO, serviu, situacaoParticipacao } from "@/lib/serviu";
import GeladeiraPainel from "./GeladeiraPainel";
import BloqueioPainel from "./BloqueioPainel";
import { podeBloquear, podeVerMotivoBloqueio } from "@/lib/bloqueioRegras";
import FotoPessoa from "../../FotoPessoa";
import { mesmaPessoa } from "@/lib/posEncontrosRegras";
import { COR_TRIBO_HEX, MESES } from "@/lib/constants";
import { corDaTribo } from "@/lib/fichaArquivos";
import { geladeiraAtiva, hojeSP, podeColocarNaGeladeira, podeTirarDaGeladeira, podeVerMotivoGeladeira } from "@/lib/geladeiraRegras";

export default async function FichaPessoaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const usuario = await requireUser();
  const { id } = await params;

  const pessoa = await db.pessoa.findUnique({
    where: { id: Number(id) },
    include: {
      foto: { select: { versao: true, por: true } },
      servos: {
        include: {
          missao: { select: { id: true, nome: true, encerradaEm: true } },
          tribosLideradas: { include: { tribo: { select: { nome: true } } } },
        },
      },
    },
  });
  if (!pessoa) notFound();

  // acampamento(s) em que a pessoa foi campista: mesma regra das travas de pós-encontros (CPF ou nome sem acento)
  const fichasNeo = await db.neocampista.findMany({
    select: {
      nome: true,
      cpf: true,
      numero: true,
      missao: { select: { id: true, nome: true, dataInicio: true, mes: true, anoCalendario: true } },
      tribo: { select: { nome: true, cor: true } },
    },
  });
  const acampamentos = fichasNeo
    .filter((f) => mesmaPessoa(pessoa, f))
    .sort((a, b) => edicaoDe(a.missao.nome) - edicaoDe(b.missao.nome) || a.missao.id - b.missao.id);
  const quando = (m: { dataInicio: string | null; mes: number | null; anoCalendario: number | null }) => {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(m.dataInicio ?? "");
    if (d) return `${d[3]}/${d[2]}/${d[1]}`;
    const mes = MESES.find((x) => x.value === m.mes)?.label;
    return [mes, m.anoCalendario].filter(Boolean).join(" de ") || null;
  };

  const hoje = hojeSP();
  const geladeiras = await db.geladeiraPessoa.findMany({ where: { pessoaId: pessoa.id }, orderBy: { colocadaEm: "desc" } });
  const ativa = geladeiraAtiva(geladeiras, hoje);
  const veMotivo = podeVerMotivoGeladeira(usuario.role);
  const participacoes = [...pessoa.servos].sort(
    (a, b) => edicaoDe(a.missao.nome) - edicaoDe(b.missao.nome) || a.missao.id - b.missao.id
  );
  // serviu = ATIVO numa missão encerrada; recusou/desistiu e missão em andamento não contam
  const servidas = participacoes.filter(serviu);
  const setores = [...new Set(servidas.map((s) => s.setor))];
  const vezesLider = servidas.filter((s) => s.tribosLideradas.length > 0).length;
  const naoServiu = participacoes.filter((s) => s.status === "RECUSOU" || s.status === "DESISTIU").length;

  const dados: [string, string | null][] = [
    ["Cidade", pessoa.cidade],
    ["Bairro", pessoa.bairro],
    ["Endereço", pessoa.endereco],
    ["Celular", pessoa.celular],
    ["E-mail", pessoa.email],
    ["Aniversário", pessoa.aniversario],
    ["Paróquia", pessoa.paroquia],
    ["Camiseta", pessoa.camiseta],
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-4">
          <FotoPessoa pessoaId={pessoa.id} nome={pessoa.nome} versao={pessoa.foto?.versao} tamanho={88} />
          <div>
            <h1 className="page-title">{pessoa.nome}</h1>
            {pessoa.foto && (
              <p className="text-xs text-[var(--ink-soft)]/60">
                Foto da conta nas pré-fichas{pessoa.foto.por === "nome_telefone" ? " (encontrada pelo nome e telefone)" : ""}
              </p>
            )}
          </div>
        </div>
        <Link href="/pessoas" className="btn-link text-sm">
          ← Pessoas
        </Link>
      </div>
      <p className="text-sm text-[var(--ink-soft)]/70 mb-6">
        {dados
          .filter(([, v]) => v)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" · ") || "Sem dados de contato."}
      </p>

      <div className="card mb-6 px-4 py-3 text-sm">
        <span className="font-medium">Fez o acampamento:</span>{" "}
        {acampamentos.length === 0 ? (
          <span className="text-[var(--ink-soft)]/70">não encontrado nas fichas do Quadrante.</span>
        ) : (
          acampamentos.map((a, i) => {
            const data = quando(a.missao);
            const hex = a.tribo ? a.tribo.cor || COR_TRIBO_HEX[a.tribo.nome] : null;
            return (
              <span key={i}>
                {i > 0 && " · "}
                {a.missao.nome}
                {data && <span className="text-[var(--ink-soft)]/70"> ({data})</span>}
                {" — tribo "}
                {a.tribo ? (
                  <span className="inline-flex items-center gap-1 font-medium">
                    {hex && (
                      <span className="inline-block h-3 w-3 rounded-full border border-black/20" style={{ backgroundColor: hex }} aria-hidden />
                    )}
                    {corDaTribo(a.tribo.nome)}
                  </span>
                ) : (
                  <span className="text-[var(--ink-soft)]/70">sem tribo</span>
                )}
                <span className="text-[var(--ink-soft)]/60"> · ficha nº {String(a.numero).padStart(3, "0")}</span>
              </span>
            );
          })
        )}
      </div>

      <BloqueioPainel
        pessoaId={pessoa.id}
        nome={pessoa.nome}
        podeBloquear={podeBloquear(usuario.role)}
        bloqueio={
          pessoa.bloqueadaEm
            ? {
                motivo: podeVerMotivoBloqueio(usuario.role) ? pessoa.bloqueioMotivo : null,
                por: podeVerMotivoBloqueio(usuario.role) ? pessoa.bloqueadaPor : null,
                em: pessoa.bloqueadaEm.toISOString(),
              }
            : null
        }
        ativaEm={participacoes.filter((s) => s.status === "ATIVO" && !s.missao.encerradaEm).map((s) => `${s.missao.nome} (${s.setor})`)}
      />

      <GeladeiraPainel
        pessoaId={pessoa.id}
        nome={pessoa.nome}
        hoje={hoje}
        ativa={ativa ? { id: ativa.id, ate: ativa.ate, motivo: veMotivo ? ativa.motivo : null, solicitadoPor: veMotivo ? ativa.solicitadoPor : null, colocadaPor: veMotivo ? ativa.colocadaPor : null } : null}
        historico={
          veMotivo
            ? geladeiras.map((g) => ({
                id: g.id,
                ate: g.ate,
                motivo: g.motivo,
                solicitadoPor: g.solicitadoPor,
                colocadaPor: g.colocadaPor,
                colocadaEm: g.colocadaEm.toISOString(),
                retiradaEm: g.retiradaEm?.toISOString() ?? null,
                retiradaPor: g.retiradaPor,
              }))
            : null
        }
        podeColocar={podeColocarNaGeladeira(usuario.role)}
        podeTirar={podeTirarDaGeladeira(usuario.role)}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="stat-card">
          <div className="stat-value">{servidas.length}</div>
          <div className="stat-label">{servidas.length === 1 ? "Missão servida" : "Missões servidas"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{setores.length}</div>
          <div className="stat-label">{setores.length === 1 ? "Setor servido" : "Setores servidos"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{vezesLider}</div>
          <div className="stat-label">Vezes líder de tribo</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{naoServiu}</div>
          <div className="stat-label">Recusou / desistiu</div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="qd-card-head">
          Histórico de missões
          <span className="ml-2 text-xs font-normal text-[var(--ink-soft)]/70">
            conta como serviu só quem ficou ATIVO até a missão ser encerrada
          </span>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="qd-thead">
            <tr>
              <th className="text-left px-4 py-2">Missão</th>
              <th className="text-left px-4 py-2">Setor</th>
              <th className="text-left px-4 py-2">Função</th>
              <th className="text-left px-4 py-2">Tribo liderada</th>
              <th className="text-left px-4 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {participacoes.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2">{s.missao.nome}</td>
                <td className="px-4 py-2">{s.setor}</td>
                <td className="px-4 py-2">{s.funcao}</td>
                <td className="px-4 py-2">
                  {s.tribosLideradas.map((t) => t.tribo.nome).join(", ") || "—"}
                </td>
                <td className="px-4 py-2">
                  {(() => {
                    const sit = situacaoParticipacao(s);
                    const cor =
                      sit === "SERVIU" ? "text-green-800 font-medium" : sit === "EM_ANDAMENTO" ? "text-[var(--ink-soft)]" : "text-[var(--signal)]";
                    return <span className={cor}>{ROTULO_SITUACAO[sit] ?? sit}</span>;
                  })()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {participacoes.length === 0 && (
          <p className="text-[var(--ink-soft)]/60 p-4">Nenhuma participação registrada.</p>
        )}
      </div>
    </div>
  );
}

import { db } from "@/lib/db";
import { criarMissao, selecionarMissao } from "@/lib/actions";
import { TIPOS_MISSAO, MESES } from "@/lib/constants";
import ExcluirMissaoButton from "./ExcluirMissaoButton";
import { missaoNaIntegracao, prefichasConfigurada } from "@/lib/prefichas";
import { sincronizarMissaoAction } from "./actionsPrefichas";
import { moverMissaoAction, ordemAutomaticaAction } from "./actionsOrdem";
import { ordenarMissoes } from "@/lib/missoes";

const BOTOES_ORDEM = [
  ["topo", "⤒", "Mover para o topo"],
  ["cima", "↑", "Subir uma posição"],
  ["baixo", "↓", "Descer uma posição"],
  ["fim", "⤓", "Mover para o fim"],
] as const;

// Lista e cadastro de missões: aba "Missões" de Configurações (/configuracoes?aba=missoes). A página chama
// requireRole("SUPER") antes de mostrar a aba.
export default async function ListaMissoes() {
  const missoes = ordenarMissoes(
    await db.missao.findMany({ include: { _count: { select: { servos: true, neocampistas: true } } } }),
  );
  const ordemManual = missoes.some((m) => m.ordem != null);
  const integrada = prefichasConfigurada();

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-[var(--ink-soft)]/80">
        <span className="flex-1 min-w-[16rem]">
          {ordemManual
            ? "Ordem escolhida à mão (vale também para Trocar missão). Missões novas aparecem no topo."
            : "Ordem automática: por tipo e da edição mais nova para a mais antiga. Use ⤒ ↑ ↓ ⤓ para arrumar à mão."}
        </span>
        {ordemManual && (
          <form action={ordemAutomaticaAction}>
            <button className="btn-link text-sm">Voltar para a ordem automática</button>
          </form>
        )}
      </div>

      <div className="card divide-y divide-[var(--line)] mb-8">
        {missoes.map((m) => (
          <div key={m.id} className="p-4 flex items-center justify-between">
            <div>
              <div className="font-medium">{m.nome}</div>
              <div className="text-sm text-[var(--ink-soft)]/60">
                {m.tipo} · {m.ano}
                {m.mes && m.anoCalendario ? ` · ${MESES.find((x) => x.value === m.mes)?.label}/${m.anoCalendario}` : ""} ·{" "}
                {m._count.servos} servos · {m._count.neocampistas} neocampistas · cerco: /cerco/{m.cercoSlug}
              </div>
              {integrada && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  {!missaoNaIntegracao(m.id) ? (
                    <span className="text-[var(--ink-soft)]/50">Pré-fichas: fora da integração</span>
                  ) : m.prefichasErro ? (
                    <span className="text-[var(--signal)]">Pré-fichas: {m.prefichasErro}</span>
                  ) : m.prefichasAcampamento ? (
                    <span className="text-[var(--success)]">Pré-fichas: ligada ao {m.prefichasAcampamento}</span>
                  ) : (
                    <span className="text-[var(--ink-soft)]/70">Pré-fichas: ainda não sincronizada</span>
                  )}
                  {missaoNaIntegracao(m.id) && (m.prefichasErro || !m.prefichasAcampamento) && (
                    <form action={sincronizarMissaoAction}>
                      <input type="hidden" name="id" value={m.id} />
                      <button className="btn-link text-xs">Sincronizar</button>
                    </form>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <div className="flex flex-col sm:flex-row gap-0.5" aria-label={`Ordem de ${m.nome}`}>
                {BOTOES_ORDEM.map(([mov, simbolo, titulo]) => (
                  <form key={mov} action={moverMissaoAction}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="mov" value={mov} />
                    <button
                      title={titulo}
                      aria-label={`${titulo}: ${m.nome}`}
                      className="h-7 w-7 rounded border border-[var(--line)] text-sm leading-none text-[var(--ink)] hover:bg-[var(--sky)]/10"
                    >
                      {simbolo}
                    </button>
                  </form>
                ))}
              </div>
              <form action={selecionarMissao}>
                <input type="hidden" name="id" value={m.id} />
                <button className="text-sm btn-primary px-3 py-1">Ativar</button>
              </form>
              <a href={`/missoes/${m.id}`} className="text-sm font-medium text-[var(--ink)] transition-colors hover:text-[var(--sky)]">
                Editar
              </a>
              <ExcluirMissaoButton id={m.id} nome={m.nome} />
            </div>
          </div>
        ))}
        {missoes.length === 0 && <p className="p-4 text-[var(--ink-soft)]/60">Nenhuma missão cadastrada.</p>}
      </div>

      <h2 className="font-bold mb-3">Nova missão</h2>
      <form action={criarMissao} className="card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input name="nome" required placeholder="Nome (ex: 22° Acampamento Sênior)" className="input col-span-2" />
        <select name="tipo" className="input">
          {TIPOS_MISSAO.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <input name="ano" type="number" required placeholder="Ano" className="input" />
        <select name="mes" className="input" defaultValue="">
          <option value="">Mês (opcional)</option>
          {MESES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <input name="anoCalendario" type="number" placeholder="Ano-calendário (ex: 2026, opcional)" className="input" />
        <label className="text-sm">
          Início (saída)
          <input name="dataInicio" type="date" className="input mt-1" />
        </label>
        <label className="text-sm">
          Encerramento
          <input name="dataFim" type="date" className="input mt-1" />
        </label>
        <input name="pixChave" placeholder="Chave PIX da inscrição (para as fichas)" className="input" />
        <input name="contatoFinanceiro" placeholder="Telefone do Setor Financeiro (para as fichas)" className="input" />
        <input name="cercoSlug" required placeholder="Slug do cerco (ex: cercosenior22)" className="input col-span-2" />
        <input name="valorInterna" type="number" step="0.01" placeholder="Valor eq. interna (160)" className="input" />
        <input name="valorExterna" type="number" step="0.01" placeholder="Valor eq. externa (80)" className="input" />
        <input name="valorCampista" type="number" step="0.01" placeholder="Valor campista (300)" className="input" />
        <input name="cercoMaxPorHorario" type="number" min={1} max={200} step={1} placeholder="Vagas por hora no Cerco (15)" className="input" />
        <button className="btn-primary px-4 py-2 col-span-2">Criar missão</button>
      </form>
    </>
  );
}

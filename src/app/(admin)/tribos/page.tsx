import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { decimal } from "@/lib/format";
import { CORES_TRIBO, COR_TRIBO_HEX as SWATCH } from "@/lib/constants";
import { removerLiderTribo } from "@/lib/actions";
import { conflitosNasTribos } from "@/lib/alertasTribo";
import { NUCLEO_PEQUENO_ATE, mesmoNucleoPequenoNasTribos, nucleosPequenos } from "@/lib/nucleosPequenos";
import { ehSetorLideres } from "@/lib/setorLideres";
import AlocarFichaForm from "./AlocarFichaForm";
import AdicionarLiderForm from "./AdicionarLiderForm";
import RemoverTodosDasTribos from "./RemoverTodosDasTribos";
import MoverCampista, { type OpcaoTribo } from "./MoverCampista";
import SortearTribosButton from "./SortearTribosButton";
import SincronizarOneDrive from "./SincronizarOneDrive";
import LiberarEvangelizacao from "./LiberarEvangelizacao";
import { prefichasParaMissao } from "@/lib/prefichas";
import { lerRelatorio } from "@/lib/prefichasDados";

async function garantirTribos(missaoId: number) {
  const existentes = await db.tribo.findMany({ where: { missaoId } });
  const nomesExistentes = new Set(existentes.map((t) => t.nome));
  const faltando = CORES_TRIBO.filter((n) => !nomesExistentes.has(n));
  if (faltando.length) {
    await db.tribo.createMany({ data: faltando.map((nome) => ({ missaoId, nome })) });
  }
  return db.tribo.findMany({
    where: { missaoId },
    include: {
      neocampistas: true,
      lideres: { include: { servo: { include: { pessoa: true } } } },
    },
    orderBy: { nome: "asc" },
  });
}

function media(nums: number[]) {
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export default async function TribosPage() {
  await requireUser();
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;

  const [comArquivo, comErro] = await Promise.all([
    db.neocampista.count({ where: { missaoId: missao.id, arquivos: { some: {} } } }),
    db.neocampista.count({ where: { missaoId: missao.id, NOT: { arquivoErro: null } } }),
  ]);
  const [tribos, fichasSemTribo, servosAtivos] = await Promise.all([
    garantirTribos(missao.id),
    db.neocampista.findMany({ where: { missaoId: missao.id, triboId: null }, orderBy: { numero: "asc" } }),
    db.servo.findMany({ where: { missaoId: missao.id, status: "ATIVO" }, include: { pessoa: true }, orderBy: { pessoa: { nome: "asc" } } }),
  ]);
  // só quem está no setor LÍDERES pode ser escolhido como líder de tribo
  const servos = servosAtivos.filter((s) => ehSetorLideres(s.setor));

  // travas para mover um campista: tribos com alguém com quem ele tem alerta, ou com líder que o conhece
  const [alertasFichas, alertasLider] = await Promise.all([
    db.fichaAlerta.findMany({ where: { origem: { missaoId: missao.id } }, select: { origemId: true, alvoId: true } }),
    db.fichaAlertaLider.findMany({ where: { ficha: { missaoId: missao.id } }, select: { fichaId: true, servoId: true } }),
  ]);
  const triboDaFicha = new Map<number, number>();
  const nomeDaFicha = new Map<number, string>();
  const nucleoDaFicha = new Map<number, string | null>();
  for (const t of tribos) for (const n of t.neocampistas) {
    triboDaFicha.set(n.id, t.id);
    nucleoDaFicha.set(n.id, n.nucleo);
    nomeDaFicha.set(n.id, `#${n.numero} ${n.nome}`);
  }
  // conflitos que já estão nas tribos (alerta cadastrado depois de a ficha entrar na tribo)
  const conflitos = conflitosNasTribos(
    tribos.flatMap((t) => t.neocampistas.map((n) => ({ id: n.id, numero: n.numero, nome: n.nome, triboId: t.id }))),
    tribos.flatMap((t) => t.lideres.map((l) => ({ triboId: t.id, servoId: l.servoId, nome: l.servo.pessoa.nome }))),
    alertasFichas,
    alertasLider,
  );
  const tribosComConflito = tribos.filter((t) => t.neocampistas.some((n) => conflitos.has(n.id))).map((t) => t.nome);
  // recomendação (não trava): fichas de núcleo pequeno (até 8 fichas na missão) em tribos diferentes
  const pequenos = nucleosPequenos([...tribos.flatMap((t) => t.neocampistas), ...fichasSemTribo]);
  const mesmoNucleo = mesmoNucleoPequenoNasTribos(
    tribos.flatMap((t) => t.neocampistas.map((n) => ({ id: n.id, numero: n.numero, nome: n.nome, nucleo: n.nucleo, triboId: t.id }))),
    pequenos,
  );
  const tribosMesmoNucleo = tribos.filter((t) => t.neocampistas.some((n) => mesmoNucleo.has(n.id))).map((t) => t.nome);
  function opcoesPara(fichaId: number, triboAtual: number): OpcaoTribo[] {
    const motivos = new Map<number, string[]>();
    const anotar = (triboId: number | undefined, motivo: string) => {
      if (triboId == null) return;
      motivos.set(triboId, [...(motivos.get(triboId) ?? []), motivo]);
    };
    for (const a of alertasFichas) {
      const outro = a.origemId === fichaId ? a.alvoId : a.alvoId === fichaId ? a.origemId : null;
      if (outro != null) anotar(triboDaFicha.get(outro), nomeDaFicha.get(outro) ?? "alerta");
    }
    for (const a of alertasLider.filter((x) => x.fichaId === fichaId)) {
      for (const t of tribos) {
        const l = t.lideres.find((x) => x.servoId === a.servoId);
        if (l) anotar(t.id, `líder ${l.servo.pessoa.nome}`);
      }
    }
    const nucleo = (nucleoDaFicha.get(fichaId) ?? "").trim();
    const aviso = (t: (typeof tribos)[number]) =>
      pequenos.has(nucleo) && t.neocampistas.some((n) => n.id !== fichaId && (n.nucleo ?? "").trim() === nucleo) ? "mesmo núcleo pequeno" : null;
    return tribos
      .filter((t) => t.id !== triboAtual)
      .map((t) => ({ id: t.id, nome: t.nome, trava: motivos.get(t.id)?.join("; ") ?? null, aviso: aviso(t) }));
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="page-title">Divisão de Tribos</h1>
        {/* uma folha por tribo: Nº, nome e telefone dos campistas */}
        <a href="/tribos/exportar" className="qd-btn qd-btn-ghost">
          Exportar tribos
        </a>
      </div>

      {conflitos.size > 0 && (
        <div role="alert" className="mb-6 rounded-lg border border-[var(--signal)]/40 bg-[var(--signal)]/10 p-4 text-sm text-[var(--ink)]">
          <p className="font-semibold text-[var(--signal)]">
            ⚠ {conflitos.size === 1 ? "1 pessoa está numa tribo onde não pode ficar" : `${conflitos.size} pessoas estão em tribos onde não podem ficar`}
          </p>
          <p className="mt-1">
            Tribos: {tribosComConflito.join(", ")}. O motivo aparece ao lado de cada nome, marcado em vermelho. Use{" "}
            <strong>Mover para…</strong> para trocar de tribo (ou remova o alerta em Fichas, se ele estiver errado).
          </p>
        </div>
      )}

      {mesmoNucleo.size > 0 && (
        <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">
            Recomendação: {mesmoNucleo.size} {mesmoNucleo.size === 1 ? "ficha de núcleo pequeno divide" : "fichas de núcleos pequenos dividem"} a tribo
            com alguém do mesmo núcleo
          </p>
          <p className="mt-1">
            Núcleo pequeno é o que tem até {NUCLEO_PEQUENO_ATE} fichas na missão (dá para pôr uma em cada tribo). Não é proibido, mas o recomendado é que essas fichas
            fiquem em tribos diferentes. Tribos: {tribosMesmoNucleo.join(", ")}. Quem está junto aparece marcado em amarelo; use{" "}
            <strong>Mover para…</strong> se quiser separar.
          </p>
        </div>
      )}

      <SortearTribosButton
        missaoId={missao.id}
        quantidade={fichasSemTribo.length}
        pendentes={fichasSemTribo.filter((f) => f.situacao !== "OK").length}
      />
      <RemoverTodosDasTribos
        missaoId={missao.id}
        quantidade={tribos.reduce((total, t) => total + t.neocampistas.length, 0)}
        prefichasEnviadas={Boolean(missao.prefichasEnviadoEm)}
      />
      <SincronizarOneDrive missaoId={missao.id} comArquivo={comArquivo} comErro={comErro} />
      <LiberarEvangelizacao
        missaoId={missao.id}
        liberadaEm={missao.fichasEvangelizacaoLiberadasEm?.toISOString() ?? null}
        liberadaPor={missao.fichasEvangelizacaoLiberadasPor}
        prefichas={
          prefichasParaMissao(missao.id)
            ? {
                enviadoEm: missao.prefichasEnviadoEm?.toISOString() ?? null,
                relatorio: lerRelatorio(missao.prefichasRelatorio),
                erro: missao.prefichasErro,
              }
            : null
        }
      />

      <div className="card p-4 mb-6">
        <h2 className="font-medium mb-3 text-[var(--ink)]">Fichas sem tribo ({fichasSemTribo.length})</h2>
        <div className="flex flex-wrap gap-2">
          {fichasSemTribo.map((f) => (
            <AlocarFichaForm key={f.id} ficha={f} tribos={tribos} />
          ))}
          {fichasSemTribo.length === 0 && <p className="text-sm text-[var(--ink-soft)]/60">Todas as fichas estão alocadas.</p>}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {tribos.map((t) => {
          const homens = t.neocampistas.filter((n) => n.sexo === "MASCULINO").length;
          const mulheres = t.neocampistas.filter((n) => n.sexo === "FEMININO").length;
          const idades = t.neocampistas.map((n) => n.idade).filter((x): x is number => x != null);
          const pesos = t.neocampistas.map((n) => n.peso).filter((x): x is number => x != null);
          const alturas = t.neocampistas.map((n) => n.altura).filter((x): x is number => x != null);

          const cor = SWATCH[t.nome] || "var(--brass)";

          return (
            <div key={t.id} className="table-shell">
              <div className="qd-card-head flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 rounded-full ring-2 ring-white shadow-sm"
                    style={{ background: cor }}
                    aria-hidden
                  />
                  {t.nome}
                </span>
                <span className="rounded-full bg-[#eef1f8] px-2.5 py-0.5 font-[var(--font-plex-mono)] text-xs font-medium text-[var(--ink)]">{t.neocampistas.length} fichas</span>
              </div>
              <div className="px-4 py-2 text-xs text-[var(--ink-soft)]/70 border-b border-[var(--line)] flex gap-3 flex-wrap">
                <span>H: {homens}</span>
                <span>M: {mulheres}</span>
                <span>Idade média: {media(idades).toFixed(0)} anos</span>
                <span>Peso médio: {media(pesos).toFixed(0)} kg</span>
                <span>Altura média: {decimal(media(alturas), 2)} m</span>
              </div>
              <div className="px-4 py-2 border-b border-[var(--line)]">
                <p className="text-xs font-medium text-[var(--ink-soft)]/70 mb-1">Líderes</p>
                <div className="flex flex-wrap gap-2 mb-2">
                  {t.lideres.map((l) => (
                    <span
                      key={l.id}
                      className="text-xs bg-[var(--sky)]/10 text-[var(--ink)] rounded-full px-2 py-1 border border-[var(--sky)]/30"
                    >
                      {l.servo.pessoa.nome}
                      <form action={removerLiderTribo} className="inline ml-1">
                        <input type="hidden" name="id" value={l.id} />
                        <button className="text-[var(--signal)]">×</button>
                      </form>
                    </span>
                  ))}
                </div>
                <AdicionarLiderForm
                  triboId={t.id}
                  servos={servos.filter((s) => !t.lideres.some((l) => l.servoId === s.id)).map((s) => ({ id: s.id, nome: s.pessoa.nome }))}
                  temLideres={servos.length > 0}
                />
              </div>
              <ul className="text-sm">
                {t.neocampistas
                  .sort((a, b) => a.numero - b.numero)
                  .map((n) => (
                    <li
                      key={n.id}
                      className={`px-4 py-2 flex items-start justify-between gap-3 border-t border-[var(--line)] first:border-t-0 ${conflitos.has(n.id) ? "bg-[var(--signal)]/10" : mesmoNucleo.has(n.id) ? "bg-amber-50" : ""}`}
                    >
                      <span>
                        #{n.numero} {n.nome}
                        <span className="ml-2 text-[var(--ink-soft)]/60 font-mono text-xs">
                          {n.sexo === "MASCULINO" ? "M" : n.sexo === "FEMININO" ? "F" : ""}
                        </span>
                        {conflitos.get(n.id)?.map((motivo) => (
                          <span key={motivo} className="block text-xs font-medium text-[var(--signal)]">
                            ⚠ Não pode ficar nesta tribo: {motivo}
                          </span>
                        ))}
                        {mesmoNucleo.has(n.id) && (
                          <span className="block text-xs text-amber-800">Recomendado separar: {mesmoNucleo.get(n.id)}</span>
                        )}
                      </span>
                      <MoverCampista fichaId={n.id} opcoes={opcoesPara(n.id, t.id)} />
                    </li>
                  ))}
                {t.neocampistas.length === 0 && (
                  <li className="px-4 py-2 text-[var(--ink-soft)]/40 text-xs">Vazia</li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

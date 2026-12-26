import Link from "next/link";
import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { adicionarAlerta, removerAlerta, removerAlertaLider } from "@/lib/actions";
import { ehSetorLideres } from "@/lib/setorLideres";
import ExcluirFichaButton from "./ExcluirFichaButton";
import DesistiuFichaButton from "./DesistiuFichaButton";
import VerEditarFichaButton from "./VerEditarFichaButton";
import ArquivoFicha from "./ArquivoFicha";
import AlertaForm from "./AlertaForm";
import { lerPartes } from "@/lib/fichaArquivos";
import { telefone } from "@/lib/format";
import { linkWhatsapp } from "@/lib/chamado";
import { filtrarFichas } from "@/lib/buscaFichas";
import { SEXOS, lerSexo } from "@/lib/fichasPorSexo";

export default async function FichasPage({ searchParams }: { searchParams: Promise<{ q?: string; salva?: string; sexo?: string }> }) {
  await requireUser();
  const params = await searchParams;
  const termo = String(params.q ?? "").slice(0, 100);
  const sexo = lerSexo(params.sexo);
  // volta do Salvar (Ver/Editar ou tela da ficha): confirma que gravou
  const salva = /^\d{1,6}$/.test(params.salva ?? "") ? params.salva : null;
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;

  const fichas = await db.neocampista.findMany({
    where: { missaoId: missao.id },
    include: {
      tribo: true,
      arquivos: { orderBy: [{ ordem: "asc" }, { id: "asc" }], select: { id: true, nome: true, url: true, partes: true } },
      alertas: { include: { alvo: true } },
      alvos: { include: { origem: true } },
      alertasLider: { include: { servo: { select: { pessoa: { select: { nome: true } }, tribosLideradas: { select: { triboId: true } } } } } },
    },
    orderBy: { numero: "asc" },
  });
  // líderes (setor LÍDERES) também podem conhecer neocampistas: a ficha não fica na tribo que eles lideram
  const lideres = (
    await db.servo.findMany({
      where: { missaoId: missao.id, status: "ATIVO" },
      select: { id: true, setor: true, pessoa: { select: { nome: true } } },
      orderBy: { pessoa: { nome: "asc" } },
    })
  ).filter((s) => ehSetorLideres(s.setor));
  // fichas online já conferidas e confirmadas: aparecem aqui com o link para a ficha online
  const fichasOnline = new Set(
    (
      await db.fichaOnline.findMany({
        where: { missaoId: missao.id, status: "CONFIRMADA", neocampistaId: { not: null } },
        select: { neocampistaId: true },
      })
    ).map((f) => f.neocampistaId),
  );
  const desistencias = await db.desistenciaNeocampista.findMany({ where: { missaoId: missao.id }, orderBy: { desistiuEm: "desc" } });
  // a busca filtra só a lista; os campos de alerta continuam com todas as fichas
  const buscadas = filtrarFichas(fichas, termo);
  const lista = sexo ? buscadas.filter((f) => f.sexo === sexo) : buscadas;
  const hrefFichas = (s: string | null) => {
    const p = new URLSearchParams({ ...(termo ? { q: termo } : {}), ...(s ? { sexo: s } : {}) });
    return `/fichas${p.size ? `?${p}` : ""}`;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="page-title">Fichas dos Núcleos (Neocampistas)</h1>
        <span className="flex gap-2">
          <Link href="/fichas/nucleos" className="qd-btn qd-btn-ghost text-sm">
            Controle por núcleo
          </Link>
          {/* nomes em ordem alfabética, masculino e feminino em folhas separadas (ou só o sexo escolhido abaixo) */}
          <Link href={`/fichas/imprimir${sexo ? `?sexo=${sexo}` : ""}`} className="qd-btn qd-btn-ghost text-sm">
            Imprimir nomes (M/F)
          </Link>
          <Link href="/fichas/novo" className="btn-primary px-4 py-2 text-sm">
            + Nova ficha
          </Link>
        </span>
      </div>

      {salva && (
        <p role="status" className="mb-4 rounded-lg border border-green-600/40 bg-green-600/10 px-4 py-2 text-sm text-green-800">
          ✓ Ficha nº {salva} salva.
        </p>
      )}

      <form className="flex flex-wrap items-center gap-3 mb-4" role="search">
        <input
          name="q"
          type="search"
          defaultValue={termo}
          placeholder="Buscar por nome, nº da ficha, CPF, telefone, núcleo ou tribo"
          aria-label="Buscar neocampista"
          className="input text-sm w-full sm:w-96"
        />
        {sexo && <input type="hidden" name="sexo" value={sexo} />}
        <button className="btn-primary px-4 py-2 text-sm">Buscar</button>
        {(termo || sexo) && (
          <>
            <Link href="/fichas" className="btn-link text-sm">
              Limpar
            </Link>
            <span className="text-sm text-[var(--ink-soft)]/70">
              {lista.length} de {fichas.length} {fichas.length === 1 ? "ficha" : "fichas"}
            </span>
          </>
        )}
      </form>

      <nav aria-label="Filtrar por sexo" className="flex flex-wrap gap-2 mb-4">
        {[{ valor: null, rotulo: "Todos" }, ...SEXOS].map((s) => {
          const qtd = s.valor ? buscadas.filter((f) => f.sexo === s.valor).length : buscadas.length;
          const atual = s.valor === sexo;
          return (
            <Link
              key={s.rotulo}
              href={hrefFichas(s.valor)}
              aria-current={atual ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${atual ? "border-[var(--sky)] bg-[var(--sky)]/10 font-medium text-[var(--ink)]" : "border-[var(--line)] text-[var(--ink-soft)]/80 hover:text-[var(--ink)]"}`}
            >
              {s.rotulo} <span className="font-mono text-xs">{qtd}</span>
            </Link>
          );
        })}
      </nav>

      <div className="card overflow-hidden mb-8">
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="qd-thead">
            <tr>
              <th className="text-left px-4 py-2">Nº</th>
              <th className="text-left px-4 py-2">Núcleo</th>
              <th className="text-left px-4 py-2">Nome</th>
              <th className="text-left px-4 py-2">Telefone</th>
              <th className="text-left px-4 py-2">Situação</th>
              <th className="text-left px-4 py-2">Tribo</th>
              <th className="text-left px-4 py-2">Alertas</th>
              <th className="text-right px-4 py-2">Ficha preenchida</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {lista.map((f) => {
              const alertas = [
                ...f.alertas.map((a) => a.alvo.nome),
                ...f.alvos.map((a) => a.origem.nome),
                ...f.alertasLider.map((a) => `Líder: ${a.servo.pessoa.nome}`),
              ];
              return (
                <tr key={f.id}>
                  <td className="px-4 py-2">{f.numero}</td>
                  <td className="px-4 py-2">{f.nucleo}</td>
                  <td className="px-4 py-2">
                    {f.nome}
                    {f.observacao && (
                      <span className="mt-0.5 block max-w-xs text-xs text-[var(--ink-soft)]" title="Observação">
                        📝 {f.observacao}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {linkWhatsapp(f.celular) ? (
                      <a
                        href={linkWhatsapp(f.celular)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Enviar mensagem no WhatsApp"
                        className="text-[var(--ink)] hover:underline"
                      >
                        {telefone(f.celular)}
                      </a>
                    ) : f.celular ? (
                      telefone(f.celular)
                    ) : (
                      <span className="text-[var(--ink-soft)]/50">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {f.situacao === "OK" ? "OK - PAGO" : f.situacao}
                    {f.pagamento === "PIX" && !f.comprovanteItemId && (
                      <Link href={`/fichas/${f.id}#comprovante`} className="block text-xs text-[var(--signal)] underline">
                        falta comprovante PIX
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-2">{f.tribo?.nome || "—"}</td>
                  <td className="px-4 py-2 text-xs text-[var(--sky)]">{alertas.join(", ") || "—"}</td>
                  <td className="px-4 py-2 text-right">
                    {fichasOnline.has(f.id) && (
                      <Link href={`/fichas/${f.id}#ficha-online`} className="block text-xs font-medium text-[var(--sky)] underline">
                        Ficha online
                      </Link>
                    )}
                    <ArquivoFicha
                      fichaId={f.id}
                      arquivos={f.arquivos.map((a) => ({ ...a, partes: a.partes == null ? null : lerPartes(a.partes) }))}
                      erro={f.arquivoErro}
                      compacto
                    />
                  </td>
                  <td className="px-4 py-2 text-right space-x-2">
                    <VerEditarFichaButton ficha={f} />
                    <DesistiuFichaButton id={f.id} numero={f.numero} nome={f.nome} nucleo={f.nucleo} />
                    <ExcluirFichaButton id={f.id} numero={f.numero} nome={f.nome} arquivos={f.arquivos.length} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        {fichas.length === 0 && <p className="p-4 text-[var(--ink-soft)]/60">Nenhuma ficha cadastrada.</p>}
        {fichas.length > 0 && lista.length === 0 && (
          <p className="p-4 text-[var(--ink-soft)]/60">Nenhuma ficha encontrada para “{termo}”.</p>
        )}
      </div>

      <h2 className="font-bold mb-3">Adicionar alerta de parentesco/amizade</h2>
      <AlertaForm
        acao={adicionarAlerta}
        fichas={fichas.map((f) => ({ id: f.id, numero: f.numero, nome: f.nome }))}
        lideres={lideres.map((l) => ({ id: l.id, nome: l.pessoa.nome }))}
      />

      <div className="card overflow-hidden">
        <div className="qd-card-head">Alertas cadastrados</div>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-[var(--line)]">
            {fichas.flatMap((f) =>
              f.alertas.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2">
                    {f.numero} — {f.nome}
                  </td>
                  <td className="px-4 py-2">↔</td>
                  <td className="px-4 py-2">
                    {a.alvo.numero} — {a.alvo.nome}
                    {f.triboId != null && a.alvo.triboId === f.triboId && (
                      <Link href="/tribos" className="block text-xs font-medium text-[var(--signal)] underline">
                        ⚠ Estão na mesma tribo ({f.tribo?.nome}): mova uma das fichas em Tribos
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <form action={removerAlerta}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn-danger-link">Remover</button>
                    </form>
                  </td>
                </tr>
              ))
            )}
            {fichas.flatMap((f) =>
              f.alertasLider.map((a) => (
                <tr key={`l${a.id}`}>
                  <td className="px-4 py-2">
                    {f.numero} — {f.nome}
                  </td>
                  <td className="px-4 py-2">↔</td>
                  <td className="px-4 py-2">
                    <span className="text-[var(--sky)] font-medium">Líder:</span> {a.servo.pessoa.nome}
                    {f.triboId != null && a.servo.tribosLideradas.some((t) => t.triboId === f.triboId) && (
                      <Link href="/tribos" className="block text-xs font-medium text-[var(--signal)] underline">
                        ⚠ A ficha está na tribo que este líder lidera ({f.tribo?.nome}): mova a ficha em Tribos
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <form action={removerAlertaLider}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn-danger-link">Remover</button>
                    </form>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>

      <div className="card overflow-hidden mt-8" id="desistencias">
        <div className="qd-card-head">Desistências ({desistencias.length})</div>
        {desistencias.length === 0 ? (
          <p className="p-4 text-sm text-[var(--ink-soft)]/60">
            Nenhuma desistência. Use o botão <strong>Desistiu</strong> na lista: a ficha é apagada e o motivo fica aqui.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="qd-thead">
                <tr>
                  <th className="text-left px-4 py-2">Nº</th>
                  <th className="text-left px-4 py-2">Núcleo</th>
                  <th className="text-left px-4 py-2">Nome</th>
                  <th className="text-left px-4 py-2">Motivo</th>
                  <th className="text-left px-4 py-2">Quando</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {desistencias.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2">{d.numero}</td>
                    <td className="px-4 py-2">{d.nucleo}</td>
                    <td className="px-4 py-2">
                      {d.nome}
                      {d.tribo && <span className="block text-xs text-[var(--ink-soft)]/60">estava na {d.tribo}</span>}
                    </td>
                    <td className="px-4 py-2 max-w-md">{d.motivo}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-xs text-[var(--ink-soft)]/80">
                      {d.desistiuEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                      <span className="block">{d.desistiuPor}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

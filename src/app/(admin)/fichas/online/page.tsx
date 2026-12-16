import Link from "next/link";
import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { lerConferencia } from "@/lib/fichaOnline";
import { numeroFicha, ROTULO_STATUS_FICHA, textoConferencia, type StatusFichaOnline } from "@/lib/fichaOnlineRegras";

const TOM_STATUS: Record<StatusFichaOnline, string> = {
  DISPONIVEL: "bg-slate-100 text-slate-700",
  ENVIADA: "bg-amber-100 text-amber-900",
  DEVOLVIDA: "bg-amber-100 text-amber-900",
  CONFIRMADA: "bg-emerald-100 text-emerald-900",
};
// filtros da lista: "com o núcleo" junta as preenchidas que o núcleo ainda não aprovou (enviadas e devolvidas)
const FILTROS = ["DISPONIVEL", "ENVIADA", "CONFIRMADA"] as const;
const naSituacao = (status: string, filtro: string) => status === filtro || (filtro === "ENVIADA" && status === "DEVOLVIDA");

// Acompanhamento: a ficha online é feita no app dos núcleos (números, contra-senhas, preenchimento e aprovação são lá).
// Aqui aparecem os números de cada núcleo e as fichas já aprovadas, que entram em Fichas como pendentes.
export default async function FichasOnlinePage({ searchParams }: { searchParams: Promise<{ status?: string; nucleo?: string; liberado?: string; apagada?: string }> }) {
  await requireUser();
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;
  const { status, nucleo, liberado, apagada } = await searchParams;
  const filtroStatus = (FILTROS as readonly string[]).includes(status ?? "") ? status : undefined;

  const todas = await db.fichaOnline.findMany({ where: { missaoId: missao.id }, orderBy: { numero: "asc" } });
  // fichas online criadas no Quadrante antigo (com contra-senha daqui) que ainda não foram levadas ao app
  const antigas = !missao.fichaOnlineNoApp && todas.some((f) => f.contraSenha !== "" && f.status !== "CONFIRMADA");
  // números não preenchidos online que viraram ficha de papel (Fichas › Nova ficha com o mesmo nº)
  const papel = new Map(
    (
      await db.neocampista.findMany({
        where: { missaoId: missao.id, numero: { in: todas.filter((f) => f.status === "DISPONIVEL").map((f) => f.numero) } },
        select: { id: true, numero: true },
      })
    ).map((n) => [n.numero, n.id]),
  );
  const contagem = Object.fromEntries(FILTROS.map((s) => [s, todas.filter((f) => naSituacao(f.status, s)).length]));
  const nucleos = [...new Set(todas.map((f) => f.nucleo).filter((n): n is string => Boolean(n)))].sort();
  const lista = todas.filter((f) => (!filtroStatus || naSituacao(f.status, filtroStatus)) && (!nucleo || f.nucleo === nucleo));
  const filtro = (s?: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (nucleo) p.set("nucleo", nucleo);
    return `/fichas/online${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Fichas online</h1>
          <p className="text-sm text-[var(--ink-soft)]/80">
            A ficha online é feita no <strong>app dos núcleos</strong>: lá o administrador cria os números de cada núcleo e as contra-senhas, o
            neocampista preenche e o próprio núcleo confere e aprova. Aqui aparecem os números de cada núcleo e as fichas aprovadas (elas entram
            em Fichas como pendentes). Depois da aprovação, desistência e correção são aqui.
          </p>
        </div>
        <span className="flex gap-2">
          <Link href="/fichas" className="qd-btn qd-btn-ghost text-sm">
            Voltar para Fichas
          </Link>
        </span>
      </div>

      {liberado && /^\d{1,4}$/.test(liberado) && (
        <p role="status" className="rounded border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          ✓ Desistência registrada e o nº {liberado} foi liberado. No app dos núcleos ele volta livre, com a mesma contra-senha: o núcleo
          pode entregar o mesmo cartão a quem for no lugar.
        </p>
      )}

      {apagada && /^\d{1,4}$/.test(apagada) && (
        <p role="status" className="rounded border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          ✓ A ficha nº {apagada} foi apagada. No app dos núcleos o número volta livre, com a mesma contra-senha.
        </p>
      )}

      {antigas && (
        <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Esta missão ainda tem fichas online criadas aqui no Quadrante, que não estão mais abertas ao público. Leve-as para o app dos núcleos:
          lá, em Missões, use “Trazer as fichas do Quadrante”. Os números, as contra-senhas e o que já foi preenchido continuam iguais.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link
          href={filtro()}
          className={`rounded-full px-3 py-1 ${!filtroStatus ? "bg-[var(--ink)] text-[var(--paper)]" : "bg-[var(--paper)]"}`}
        >
          Todas ({todas.length})
        </Link>
        {FILTROS.map((s) => (
          <Link
            key={s}
            href={filtro(s)}
            className={`rounded-full px-3 py-1 ${filtroStatus === s ? "bg-[var(--ink)] text-[var(--paper)]" : TOM_STATUS[s]}`}
          >
            {ROTULO_STATUS_FICHA[s]} ({contagem[s]})
          </Link>
        ))}
        {nucleos.length > 0 && (
          <form className="ml-auto flex items-center gap-2" action="/fichas/online">
            {filtroStatus && <input type="hidden" name="status" value={filtroStatus} />}
            <select name="nucleo" defaultValue={nucleo ?? ""} className="input text-sm">
              <option value="">Todos os núcleos</option>
              {nucleos.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <button className="qd-btn qd-btn-ghost text-sm">Filtrar</button>
          </form>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="qd-thead">
              <tr>
                <th className="px-4 py-2 text-left">Nº</th>
                <th className="px-4 py-2 text-left">Núcleo</th>
                <th className="px-4 py-2 text-left">Situação</th>
                <th className="px-4 py-2 text-left">Nome</th>
                <th className="px-4 py-2 text-left">Pré-ficha</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {lista.map((f) => {
                const st = f.status as StatusFichaOnline;
                const conf = f.status === "DISPONIVEL" ? null : textoConferencia(lerConferencia(f.prefichas), f.nome ?? "");
                return (
                  <tr key={f.id}>
                    <td className="px-4 py-2 font-[var(--font-plex-mono)]">{numeroFicha(f.numero)}</td>
                    <td className="px-4 py-2">{f.nucleo ?? "—"}</td>
                    <td className="px-4 py-2">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${TOM_STATUS[st] ?? ""}`}>
                        {papel.has(f.numero) && f.status === "DISPONIVEL"
                          ? "Usada no papel"
                          : (ROTULO_STATUS_FICHA[st] ?? f.status)}
                      </span>
                    </td>
                    <td className="px-4 py-2">{f.nome ?? "—"}</td>
                    <td className="px-4 py-2 text-xs">
                      {conf && (
                        <span className={conf.tom === "ok" ? "text-emerald-800" : "text-amber-800"} title={conf.texto}>
                          {conf.tom === "ok" ? "✓ confere" : "⚠ conferir"}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      {f.status === "DISPONIVEL" && papel.has(f.numero) ? (
                        <Link href={`/fichas/${papel.get(f.numero)}`} className="btn-link text-xs">
                          Ver ficha de papel
                        </Link>
                      ) : f.dados ? (
                        <Link href={`/fichas/online/${f.id}`} className="btn-primary px-3 py-1 text-xs">
                          Ver ficha
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {lista.length === 0 && (
          <p className="p-4 text-[var(--ink-soft)]/70">
            {todas.length ? "Nenhuma ficha neste filtro." : "Nenhum número de ficha online criado ainda nesta missão (quem cria é o app dos núcleos)."}
          </p>
        )}
      </div>
    </div>
  );
}

import Link from "next/link";
import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { excluirFichaOnlineAction, novaContraSenhaAction } from "@/lib/actionsFichaOnline";
import { lerConferencia, linkFichaOnline } from "@/lib/fichaOnline";
import {
  formatarContraSenha,
  numeroFicha,
  ROTULO_STATUS_FICHA,
  STATUS_FICHA_ONLINE,
  textoConferencia,
  type StatusFichaOnline,
} from "@/lib/fichaOnlineRegras";
import { GerarContraSenhas, PublicarFichaOnline } from "./ControlesFichaOnline";

const TOM_STATUS: Record<StatusFichaOnline, string> = {
  DISPONIVEL: "bg-slate-100 text-slate-700",
  ENVIADA: "bg-amber-100 text-amber-900",
  DEVOLVIDA: "bg-orange-100 text-orange-900",
  CONFIRMADA: "bg-emerald-100 text-emerald-900",
};

export default async function FichasOnlinePage({ searchParams }: { searchParams: Promise<{ status?: string; nucleo?: string; liberado?: string; apagada?: string }> }) {
  const usuario = await requireUser();
  // a conferência é de SUPER, ADMIN e secretaria; criar as fichas (contra-senhas, abrir/fechar, excluir) só do SUPER
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;
  // ficha online feita no app dos núcleos: aqui só se acompanha (números de cada núcleo) e se veem as aprovadas
  const noApp = missao.fichaOnlineNoApp;
  const isSuper = usuario.role === "SUPER" && !noApp;
  const { status, nucleo, liberado, apagada } = await searchParams;
  const filtroStatus = STATUS_FICHA_ONLINE.includes(status as StatusFichaOnline) ? (status as StatusFichaOnline) : undefined;

  const todas = await db.fichaOnline.findMany({ where: { missaoId: missao.id }, orderBy: { numero: "asc" } });
  // números não preenchidos online que viraram ficha de papel (Fichas › Nova ficha com o mesmo nº)
  const papel = new Map(
    (
      await db.neocampista.findMany({
        where: { missaoId: missao.id, numero: { in: todas.filter((f) => f.status === "DISPONIVEL").map((f) => f.numero) } },
        select: { id: true, numero: true },
      })
    ).map((n) => [n.numero, n.id]),
  );
  const contagem = Object.fromEntries(STATUS_FICHA_ONLINE.map((s) => [s, todas.filter((f) => f.status === s).length]));
  const nucleos = [...new Set(todas.map((f) => f.nucleo).filter((n): n is string => Boolean(n)))].sort();
  const lista = todas.filter((f) => (!filtroStatus || f.status === filtroStatus) && (!nucleo || f.nucleo === nucleo));
  const maxNumero = Math.max(
    0,
    ...todas.map((f) => f.numero),
    (await db.neocampista.aggregate({ where: { missaoId: missao.id }, _max: { numero: true } }))._max.numero ?? 0,
  );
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
          {noApp ? (
            <p className="text-sm text-[var(--ink-soft)]/80">
              A ficha online desta missão é feita no <strong>app dos núcleos</strong>: lá o administrador cria os números de cada núcleo e as
              contra-senhas, e o próprio núcleo confere e aprova. Aqui aparecem os números de cada núcleo e, já confirmadas, as fichas aprovadas
              (elas entram em Fichas como pendentes). Depois da aprovação, desistência e correção são aqui, em Fichas.
            </p>
          ) : (
          <p className="text-sm text-[var(--ink-soft)]/80">
            Cada nº de ficha tem a sua contra-senha. O núcleo entrega o nº e a contra-senha ao neocampista, ele preenche pelo celular e a
            secretaria (ou o admin) confere. Só o superadmin cria as fichas e as contra-senhas; depois de confirmada, a ficha aparece em
            Fichas (Neocampistas).
          </p>
          )}
        </div>
        <span className="flex gap-2">
          {isSuper && (
            <Link
              href={`/fichas/online/imprimir${nucleo ? `?nucleo=${encodeURIComponent(nucleo)}` : ""}`}
              className="qd-btn qd-btn-ghost text-sm"
            >
              Imprimir contra-senhas
            </Link>
          )}
          <Link href="/fichas" className="qd-btn qd-btn-ghost text-sm">
            Voltar para Fichas
          </Link>
        </span>
      </div>

      {liberado && /^\d{1,4}$/.test(liberado) && (
        <p role="status" className="rounded border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          ✓ Desistência registrada e o nº {liberado} foi liberado. A contra-senha continua a mesma: o núcleo pode entregar o mesmo cartão a
          quem for no lugar.
        </p>
      )}

      {apagada && /^\d{1,4}$/.test(apagada) && (
        <p role="status" className="rounded border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          ✓ O preenchimento da ficha nº {apagada} foi apagado. Ela voltou em branco, com a mesma contra-senha.
        </p>
      )}

      {isSuper && (
        <>
          <PublicarFichaOnline
            missaoId={missao.id}
            publicada={missao.fichaOnlinePublicada}
            link={await linkFichaOnline(missao.cercoSlug)}
          />

          <div>
            <h2 className="mb-2 font-bold">Gerar contra-senhas</h2>
            <GerarContraSenhas missaoId={missao.id} proximo={maxNumero + 1} />
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link
          href={filtro()}
          className={`rounded-full px-3 py-1 ${!filtroStatus ? "bg-[var(--ink)] text-[var(--paper)]" : "bg-[var(--paper)]"}`}
        >
          Todas ({todas.length})
        </Link>
        {STATUS_FICHA_ONLINE.map((s) => (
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
                {isSuper && <th className="px-4 py-2 text-left">Contra-senha</th>}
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
                    {isSuper && (
                      <td className="px-4 py-2 font-[var(--font-plex-mono)] tracking-wider">
                        {f.status === "CONFIRMADA" ? "—" : formatarContraSenha(f.contraSenha)}
                      </td>
                    )}
                    <td className="px-4 py-2">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${TOM_STATUS[st] ?? ""}`}>
                        {papel.has(f.numero) && f.status === "DISPONIVEL"
                          ? "Usada no papel"
                          : noApp && f.status === "ENVIADA"
                            ? "Com o núcleo (app)"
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
                      ) : f.status === "DISPONIVEL" ? (
                        isSuper && (
                          <span className="inline-flex gap-3">
                            <form action={novaContraSenhaAction}>
                              <input type="hidden" name="id" value={f.id} />
                              <button className="btn-link text-xs">Nova contra-senha</button>
                            </form>
                            <form action={excluirFichaOnlineAction}>
                              <input type="hidden" name="id" value={f.id} />
                              <button className="btn-link text-xs text-[var(--signal)]">Excluir</button>
                            </form>
                          </span>
                        )
                      ) : noApp && f.status !== "CONFIRMADA" ? null : (
                        <Link href={`/fichas/online/${f.id}`} className="btn-primary px-3 py-1 text-xs">
                          {f.status === "ENVIADA" ? "Conferir" : "Ver ficha"}
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {lista.length === 0 && (
          <p className="p-4 text-[var(--ink-soft)]/70">
            {todas.length
              ? "Nenhuma ficha neste filtro."
              : isSuper
                ? "Nenhuma contra-senha gerada ainda. Use “Gerar contra-senhas” acima."
                : "Nenhuma ficha online criada ainda nesta missão (quem cria é o superadmin)."}
          </p>
        )}
      </div>
    </div>
  );
}

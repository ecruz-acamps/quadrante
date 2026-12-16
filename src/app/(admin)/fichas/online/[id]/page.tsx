import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { podeAcessarMissao } from "@/lib/autorizacao";
import { db } from "@/lib/db";
import { lerConferencia, lerDados } from "@/lib/fichaOnline";
import { numeroFicha, ROTULO_STATUS_FICHA, textoConferencia, type StatusFichaOnline } from "@/lib/fichaOnlineRegras";
import DesistiuFichaOnline from "./DesistiuFichaOnline";
import PdfFichaOnline from "../../PdfFichaOnline";
import { situacaoPdfOnline } from "@/lib/fichaOnlinePdf";

import DadosFichaOnline, { dataHora } from "../../DadosFichaOnline";
import SelfieFicha from "../../SelfieFicha";
import { podeConferirFichaOnline } from "@/lib/selfie";

export default async function FichaOnlineDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireUser();
  if (!podeConferirFichaOnline(usuario.role)) notFound();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const ficha = await db.fichaOnline.findUnique({
    where: { id },
    include: { missao: true, selfie: { select: { atualizadaEm: true } } },
  });
  if (!ficha || !(await podeAcessarMissao(usuario, ficha.missaoId))) notFound();
  const d = lerDados(ficha.dados);
  // número só espelhado do app (ainda não aprovado): os dados ficam lá, com o núcleo
  if (!d) notFound();
  // a ficha criada em Fichas (Neocampistas) quando chegou aprovada ainda existe? (pode ter sido apagada lá antes)
  const emFichas =
    ficha.status === "CONFIRMADA" && ficha.neocampistaId
      ? Boolean(await db.neocampista.findUnique({ where: { id: ficha.neocampistaId }, select: { id: true } }))
      : false;
  const conf = textoConferencia(lerConferencia(ficha.prefichas), ficha.nome ?? "");

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">
          Ficha online nº {numeroFicha(ficha.numero)}
          {ficha.nome ? ` — ${ficha.nome}` : ""}
        </h1>
        <Link href="/fichas/online" className="qd-btn qd-btn-ghost text-sm">
          Voltar
        </Link>
      </div>

      <div className="card flex flex-wrap items-start gap-4 p-4 text-sm">
        <SelfieFicha fichaOnlineId={ficha.id} nome={ficha.nome ?? ""} versao={ficha.selfie?.atualizadaEm} />
        <div className="min-w-0 flex-1 space-y-1">
          <p>
            <strong>Situação:</strong> {ROTULO_STATUS_FICHA[ficha.status as StatusFichaOnline] ?? ficha.status}
            {ficha.confirmadaEm && ` em ${dataHora(ficha.confirmadaEm)} por ${ficha.confirmadaPor}`}
          </p>
          <p>
            <strong>Enviada em:</strong> {dataHora(ficha.enviadaEm)} · <strong>Núcleo:</strong> {ficha.nucleo ?? "—"}
          </p>
          <p className={conf.tom === "ok" ? "text-emerald-800" : "font-medium text-amber-800"}>
            {conf.tom === "ok" ? "✓ " : "⚠ "}
            {conf.texto}
          </p>
          {emFichas && (
            <p>
              <Link href={`/fichas/${ficha.neocampistaId}`} className="btn-link">
                Abrir em Fichas (Neocampistas)
              </Link>
            </p>
          )}
        </div>
      </div>

      {ficha.status === "CONFIRMADA" ? (
        <>
          <PdfFichaOnline
            fichaOnlineId={ficha.id}
            situacao={ficha.neocampistaId ? await situacaoPdfOnline(ficha.neocampistaId, ficha.numero) : null}
          />
          <DesistiuFichaOnline id={ficha.id} numero={numeroFicha(ficha.numero)} emFichas={emFichas} />
        </>
      ) : (
        <p className="card p-4 text-sm text-[var(--ink-soft)]">
          Ficha preenchida no Quadrante antigo e ainda não aprovada. A conferência agora é no app dos núcleos: traga as fichas desta missão
          para o app (lá, em Missões › Trazer as fichas do Quadrante).
        </p>
      )}

      <DadosFichaOnline dados={d} aceiteEm={ficha.aceiteEm} ipEnvio={ficha.ipEnvio} />
    </div>
  );
}

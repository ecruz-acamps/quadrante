import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { podeAcessarMissao } from "@/lib/autorizacao";
import { db } from "@/lib/db";
import { lerConferencia, lerDados, linkFichaOnline } from "@/lib/fichaOnline";
import { numeroFicha, ROTULO_STATUS_FICHA, textoConferencia, type StatusFichaOnline } from "@/lib/fichaOnlineRegras";
import ConferirFicha from "./ConferirFicha";
import DesistiuFichaOnline from "./DesistiuFichaOnline";
import PdfFichaOnline from "../../PdfFichaOnline";
import { situacaoPdfOnline } from "@/lib/fichaOnlinePdf";

import DadosFichaOnline, { dataHora } from "../../DadosFichaOnline";
import SelfieFicha from "../../SelfieFicha";
import { podeConferirFichaOnline } from "@/lib/selfie";

export default async function FichaOnlineDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireUser();
  if (!podeConferirFichaOnline(usuario.role)) notFound();
  const { id } = await params;
  const ficha = await db.fichaOnline.findUnique({
    where: { id: Number(id) },
    include: { missao: true, selfie: { select: { atualizadaEm: true } } },
  });
  if (!ficha || !(await podeAcessarMissao(usuario, ficha.missaoId))) notFound();
  const d = lerDados(ficha.dados);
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
        {ficha.status !== "DISPONIVEL" && (
          <SelfieFicha fichaOnlineId={ficha.id} nome={ficha.nome ?? ""} versao={ficha.selfie?.atualizadaEm} />
        )}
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
          {ficha.status === "DEVOLVIDA" && ficha.motivoDevolucao && (
            <p className="text-orange-900">
              <strong>Devolvida:</strong> {ficha.motivoDevolucao}
            </p>
          )}
          {ficha.neocampistaId && (
            <p>
              <Link href={`/fichas/${ficha.neocampistaId}`} className="btn-link">
                Abrir em Fichas (Neocampistas)
              </Link>
            </p>
          )}
        </div>
      </div>

      <ConferirFicha
        id={ficha.id}
        status={ficha.status}
        nome={ficha.nome ?? ""}
        celular={ficha.celular}
        missaoNome={ficha.missao.nome}
        nucleo={ficha.nucleo}
        link={await linkFichaOnline(ficha.missao.cercoSlug)}
      />

      {d && (
        <PdfFichaOnline
          fichaOnlineId={ficha.id}
          situacao={ficha.status === "CONFIRMADA" && ficha.neocampistaId ? await situacaoPdfOnline(ficha.neocampistaId, ficha.numero) : null}
        />
      )}
      {(ficha.status === "ENVIADA" || ficha.status === "DEVOLVIDA") && <DesistiuFichaOnline id={ficha.id} numero={numeroFicha(ficha.numero)} />}
      {ficha.status === "CONFIRMADA" && ficha.neocampistaId && (
        <p className="card p-4 text-sm text-[var(--ink-soft)]">
          Se o campista desistir, use <strong>Desistiu</strong>; para apagar a ficha, use <strong>Excluir</strong> na{" "}
          <Link href={`/fichas/${ficha.neocampistaId}`} className="btn-link">
            ficha em Fichas (Neocampistas)
          </Link>
          . O nº {numeroFicha(ficha.numero)} volta para cá como não preenchido, com a mesma contra-senha, para quem o núcleo mandar no lugar.
        </p>
      )}

      {d && <DadosFichaOnline dados={d} aceiteEm={ficha.aceiteEm} ipEnvio={ficha.ipEnvio} />}
    </div>
  );
}

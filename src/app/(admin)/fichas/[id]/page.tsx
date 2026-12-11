import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { acessoRegistros } from "@/lib/autorizacao";
import { atualizarFicha } from "@/lib/actions";
import FichaForm from "../FichaForm";
import ArquivoFicha from "../ArquivoFicha";
import { lerPartes } from "@/lib/fichaArquivos";
import Link from "next/link";
import { notFound } from "next/navigation";
import { lerDados } from "@/lib/fichaOnline";
import DadosFichaOnline, { dataHora } from "../DadosFichaOnline";
import SelfieFicha from "../SelfieFicha";
import PdfFichaOnline from "../PdfFichaOnline";
import { situacaoPdfOnline } from "@/lib/fichaOnlinePdf";
import { podeVerSelfie } from "@/lib/selfie";

export default async function EditarFichaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nova?: string }>;
}) {
  const usuario = await requireUser();
  const { id } = await params;
  const { nova } = await searchParams;
  if (!(await acessoRegistros(usuario, ["ficha", Number(id)]))) notFound();
  const ficha = await db.neocampista.findUnique({
    where: { id: Number(id) },
    include: { arquivos: { orderBy: [{ ordem: "asc" }, { id: "asc" }], select: { id: true, nome: true, url: true, partes: true } } },
  });
  if (!ficha) notFound();
  // ficha online já conferida e confirmada (SUPER, ADMIN ou secretaria): os dados preenchidos pelo neocampista ficam visíveis aqui
  const online = await db.fichaOnline.findFirst({
    where: { neocampistaId: ficha.id, missaoId: ficha.missaoId, status: "CONFIRMADA" },
    select: { id: true, numero: true, selfie: { select: { atualizadaEm: true } }, dados: true, aceiteEm: true, ipEnvio: true, enviadaEm: true, confirmadaEm: true, confirmadaPor: true },
  });
  const dadosOnline = online ? lerDados(online.dados) : null;

  return (
    <div className="max-w-3xl">
      <h1 className="page-title mb-6">{nova ? "Ficha cadastrada" : "Editar ficha"} #{ficha.numero}</h1>

      <div className="card p-4 mb-6 space-y-2">
        {nova && (
          <p className="text-sm text-green-700">
            Ficha de {ficha.nome} salva. Agora envie a ficha preenchida (foto ou PDF).{" "}
            <Link href="/fichas/novo" className="underline text-[var(--ink)]">Cadastrar outra ficha</Link>
          </p>
        )}
        <h2 className="font-medium text-[var(--ink)]">Ficha preenchida</h2>
        <p className="text-xs text-[var(--ink-soft)]/70">
          Vai para o OneDrive (pasta da missão › Fichas) com o nome &quot;{String(ficha.numero).padStart(3, "0")} - {ficha.nome}&quot;; com mais de
          uma foto, todas entram no mesmo PDF (uma por página). Depois do sorteio, uma cópia vai para a pasta da cor da tribo.
        </p>
        <ArquivoFicha
          fichaId={ficha.id}
          arquivos={ficha.arquivos.map((a) => ({ ...a, partes: a.partes == null ? null : lerPartes(a.partes) }))}
          erro={ficha.arquivoErro}
        />
      </div>
      <form action={atualizarFicha} className="card p-6 space-y-4">
        <input type="hidden" name="id" value={ficha.id} />
        <FichaForm ficha={ficha} />
        <button className="btn-primary px-6 py-2">Salvar</button>
      </form>

      {online && dadosOnline && (
        <div id="ficha-online" className="mt-8 space-y-5 scroll-mt-6">
          <div>
            <h2 className="text-lg font-bold text-[var(--ink)]">Ficha online preenchida</h2>
            <p className="text-sm text-[var(--ink-soft)]/80">
              Enviada em {dataHora(online.enviadaEm)} · conferida em {dataHora(online.confirmadaEm)}
              {online.confirmadaPor ? ` por ${online.confirmadaPor}` : ""}
            </p>
          </div>
          {podeVerSelfie(usuario.role) && (
            <PdfFichaOnline fichaOnlineId={online.id} situacao={await situacaoPdfOnline(ficha.id, online.numero)} />
          )}
          {podeVerSelfie(usuario.role) && <SelfieFicha fichaOnlineId={online.id} nome={ficha.nome} versao={online.selfie?.atualizadaEm} />}
          <DadosFichaOnline dados={dadosOnline} aceiteEm={online.aceiteEm} ipEnvio={online.ipEnvio} />
        </div>
      )}
    </div>
  );
}

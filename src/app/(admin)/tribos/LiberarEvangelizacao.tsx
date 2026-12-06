"use client";

import { useState } from "react";
import { liberarEvangelizacaoAction, reenviarPrefichasAction } from "./actionsLiberacao";
import { resumoRelatorio, separarNaoEncontrados, type RelatorioPrefichas } from "@/lib/prefichasDados";

type Props = {
  missaoId: number;
  liberadaEm: string | null;
  liberadaPor: string | null;
  // integração com as pré-fichas (null = desligada)
  prefichas: { enviadoEm: string | null; relatorio: RelatorioPrefichas | null; erro: string | null } | null;
};

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function Lista({ titulo, itens }: { titulo: string; itens: string[] }) {
  if (!itens.length) return null;
  return (
    <details className="mt-1">
      <summary className="cursor-pointer">
        {titulo} ({itens.length})
      </summary>
      <ul className="ml-4 list-disc">
        {itens.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </details>
  );
}

export default function LiberarEvangelizacao({ missaoId, liberadaEm, liberadaPor, prefichas }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function mudar(liberar: boolean) {
    const pergunta = liberar
      ? `Confirmar QUADRANTE OK?\n\nA Evangelização passa a poder baixar as fichas preenchidas separadas por tribo.${
          prefichas ? "\n\nOs neocampistas desta missão também saem da fila de espera das pré-fichas (pelo CPF), com a tribo." : ""
        }`
      : "Desfazer a liberação? A Evangelização deixa de poder baixar as fichas até você liberar de novo.\n\n(As pré-fichas não mudam.)";
    if (!window.confirm(pergunta)) return;
    setOcupado(true);
    setErro(null);
    setAviso(null);
    const r = await liberarEvangelizacaoAction(missaoId, liberar).catch(() => ({ erro: "Falha na conexão.", avisoPrefichas: undefined }));
    if (r.erro) setErro(r.erro);
    if (r.avisoPrefichas) setAviso(r.avisoPrefichas);
    setOcupado(false);
  }

  async function reenviar() {
    setOcupado(true);
    setErro(null);
    setAviso(null);
    const r = await reenviarPrefichasAction(missaoId).catch(() => ({ erro: "Falha na conexão." }));
    if (r.erro) setErro(r.erro);
    setOcupado(false);
  }

  const quando = liberadaEm ? dataHora(liberadaEm) : null;
  const rel = prefichas?.relatorio ?? null;
  const nao = rel ? separarNaoEncontrados(rel) : null;

  return (
    <div className={`card p-4 mb-6 flex flex-wrap items-center gap-3 text-sm ${liberadaEm ? "border border-green-700/30" : ""}`}>
      {liberadaEm ? (
        <>
          <span className="flex-1 min-w-[14rem] text-green-800">
            ✓ <strong>Liberado para a Evangelização</strong> em {quando}
            {liberadaPor ? ` por ${liberadaPor}` : ""}. Ela já pode baixar as fichas separadas por tribo.
          </span>
          <button type="button" disabled={ocupado} onClick={() => mudar(false)} className="btn-link text-xs">
            Desfazer liberação
          </button>
          {prefichas && (
            <div className="w-full border-t border-[var(--line)] pt-2 text-xs" data-prefichas>
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex-1 min-w-[14rem]">
                  <strong>Pré-fichas:</strong>{" "}
                  {prefichas.erro ? (
                    <span className="text-[var(--signal)]">{prefichas.erro}</span>
                  ) : rel ? (
                    <>
                      {rel.acampamento}: {resumoRelatorio(rel)}
                      {prefichas.enviadoEm ? ` (enviado em ${dataHora(prefichas.enviadoEm)})` : ""}
                    </>
                  ) : (
                    <span className="text-[var(--ink-soft)]/70">ainda não enviado</span>
                  )}
                </span>
                <button type="button" disabled={ocupado} onClick={reenviar} className="btn-link text-xs">
                  {ocupado ? "Enviando…" : "Reenviar às pré-fichas"}
                </button>
              </div>
              {rel && (
                <>
                  <Lista
                    titulo="CPF não bate com a pré-ficha (corrija o CPF na ficha e clique em Reenviar)"
                    itens={nao?.talvez ?? []}
                  />
                  <Lista
                    titulo="Sem pré-ficha (registrados no acampamento lá; se preencherem uma pré-ficha, ela avisa que já fizeram)"
                    itens={nao?.semPreficha ?? []}
                  />
                  <Lista titulo="CPF não encontrado nas pré-fichas" itens={nao?.antigos ?? []} />
                  <Lista titulo="Sem CPF válido na ficha" itens={rel.cpfInvalido.map((x) => x.nome)} />
                  <Lista titulo="Tribo que não existe nas pré-fichas (ficou sem tribo lá)" itens={rel.tribosDesconhecidas} />
                  <Lista titulo="Voltaram para a fila (saíram das fichas)" itens={rel.voltaramParaFila.map((x) => x.nome)} />
                </>
              )}
              <p className="mt-1 text-[var(--ink-soft)]/60">
                Mudou alguma ficha ou tribo depois de liberar? Clique em “Reenviar às pré-fichas”.
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          <span className="flex-1 min-w-[14rem] text-[var(--ink-soft)]">
            Quando as tribos estiverem prontas, libere para a Evangelização baixar as fichas preenchidas separadas por tribo
            {prefichas ? " (e tirar os neocampistas da fila de espera das pré-fichas)" : ""}.
          </span>
          <button type="button" disabled={ocupado} onClick={() => mudar(true)} className="btn-primary px-4 py-2 text-sm">
            {ocupado ? "Liberando…" : "QUADRANTE OK - Liberar Evangelização"}
          </button>
        </>
      )}
      {erro && <span className="w-full text-xs text-[var(--signal)]">{erro}</span>}
      {aviso && <span className="w-full text-xs text-[var(--signal)]">{aviso}</span>}
    </div>
  );
}

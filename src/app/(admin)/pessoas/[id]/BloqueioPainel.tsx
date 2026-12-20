"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { bloquearPessoa, desbloquearPessoa } from "@/lib/actionsBloqueio";

// Bloqueio para sempre: o SUPER bloqueia e desbloqueia; ADMIN vê o motivo; os demais só o aviso.
export default function BloqueioPainel({
  pessoaId,
  nome,
  bloqueio,
  podeBloquear,
  ativaEm,
}: {
  pessoaId: number;
  nome: string;
  bloqueio: { motivo: string | null; por: string | null; em: string } | null;
  podeBloquear: boolean;
  ativaEm: string[]; // missões em andamento em que ainda está como Ativo
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (!bloqueio && !podeBloquear) return null;

  async function bloquear() {
    setErro("");
    setEnviando(true);
    const r = await bloquearPessoa(pessoaId, motivo).catch(() => ({ erro: "Falha na conexão. Tente de novo." }));
    setEnviando(false);
    if ("erro" in r) return setErro(r.erro);
    setAberto(false);
    setMotivo("");
    router.refresh();
  }

  async function desbloquear() {
    if (!window.confirm(`Desbloquear ${nome}? Ele(a) volta a poder ser chamado(a) para servir.`)) return;
    setEnviando(true);
    const r = await desbloquearPessoa(pessoaId).catch(() => ({ erro: "Falha na conexão." }));
    setEnviando(false);
    if ("erro" in r) window.alert(r.erro);
    else router.refresh();
  }

  return (
    <div id="bloqueio" className={`card p-4 mb-6 ${bloqueio ? "border border-red-300 bg-red-50/70" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          {bloqueio ? (
            <>
              <p className="font-semibold text-red-800">⛔ Bloqueado(a) para sempre: não pode mais ser chamado(a) para servir</p>
              {bloqueio.motivo && <p className="text-[var(--ink-soft)]">Motivo: {bloqueio.motivo}</p>}
              <p className="text-xs text-[var(--ink-soft)]/70 mt-1">
                {bloqueio.por ? `Bloqueado(a) por ${bloqueio.por} em ` : "Desde "}
                {new Date(bloqueio.em).toLocaleDateString("pt-BR")}. Nenhuma missão consegue adicionar, nem com código de liberação. Só o SUPER desbloqueia.
              </p>
              {ativaEm.length > 0 && (
                <p className="text-xs font-medium text-red-800 mt-1">
                  Ainda está como servo em: {ativaEm.join(", ")}. O bloqueio vale para o que vier; tire de lá se for o caso.
                </p>
              )}
            </>
          ) : (
            <p className="text-[var(--ink-soft)]/80">Bloqueio: não está bloqueado(a).</p>
          )}
        </div>
        {podeBloquear && (
          <div className="text-sm">
            {bloqueio ? (
              <button type="button" onClick={desbloquear} disabled={enviando} className="btn-link">
                Desbloquear
              </button>
            ) : (
              <button type="button" onClick={() => setAberto(true)} className="qd-btn qd-btn-ghost text-red-700">
                ⛔ Bloquear para sempre
              </button>
            )}
          </div>
        )}
      </div>

      {aberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !enviando) setAberto(false);
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="bloqueio-titulo" className="card w-full max-w-md p-5 space-y-4">
            <div>
              <p id="bloqueio-titulo" className="font-medium text-red-800">
                ⛔ Bloquear para sempre
              </p>
              <p className="text-sm text-[var(--ink-soft)]/80">{nome}</p>
            </div>
            <p className="text-sm text-[var(--ink-soft)]">
              {nome} não poderá mais ser adicionado(a) como servo em nenhuma missão: nem pelo Quadrante, nem pela inscrição de
              servos, nem com código de liberação. Só o SUPER desbloqueia.
            </p>
            <label className="block text-sm">
              Motivo
              <textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={1000}
                rows={4}
                className="input w-full mt-1"
                placeholder="Só SUPER e ADMIN veem o motivo."
              />
            </label>
            {erro && (
              <p role="alert" className="text-sm text-[var(--signal)]">
                {erro}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAberto(false)} disabled={enviando} className="btn-link text-sm">
                Cancelar
              </button>
              <button
                type="button"
                onClick={bloquear}
                disabled={enviando || motivo.trim().length < 3}
                className="rounded px-4 py-1.5 text-sm font-medium text-white bg-red-700 hover:bg-red-800 disabled:opacity-50"
              >
                {enviando ? "Salvando..." : "Bloquear"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { confirmarFichaOnlineAction, devolverFichaOnlineAction } from "@/lib/actionsFichaOnline";
import { linkWhatsapp } from "@/lib/chamado";
import { mensagemConfirmacao, mensagemDevolucao } from "@/lib/fichaOnlineRegras";
import { NUCLEOS } from "@/lib/nucleos";

export default function ConferirFicha({
  id, status, nome, celular, missaoNome, nucleo, link,
}: {
  id: number; status: string; nome: string; celular: string | null; missaoNome: string; nucleo: string | null; link: string;
}) {
  const [pending, start] = useTransition();
  const [erro, setErro] = useState("");
  const [nucleoEscolhido, setNucleo] = useState(nucleo ?? "");
  const [motivo, setMotivo] = useState("");
  const [devolvendo, setDevolvendo] = useState(false);
  const [feito, setFeito] = useState<"confirmada" | "devolvida" | null>(status === "CONFIRMADA" ? "confirmada" : null);

  const whatsConfirmacao = linkWhatsapp(celular, mensagemConfirmacao(nome, missaoNome));
  const whatsDevolucao = linkWhatsapp(celular, mensagemDevolucao(nome, missaoNome, motivo, link));

  if (feito === "confirmada") {
    return (
      <div className="card space-y-3 border-emerald-200 p-5">
        <p className="font-semibold text-emerald-900">✓ Inscrição confirmada. A ficha já está em Fichas (Neocampistas).</p>
        {whatsConfirmacao ? (
          <a href={whatsConfirmacao} target="_blank" rel="noopener noreferrer" className="btn-primary inline-block px-4 py-2 text-sm">
            Enviar a confirmação no WhatsApp
          </a>
        ) : (
          <p className="text-sm text-[var(--signal)]">Celular inválido: avise a pessoa por outro meio.</p>
        )}
      </div>
    );
  }
  if (feito === "devolvida") {
    return (
      <div className="card space-y-3 p-5">
        <p className="font-semibold text-orange-900">Ficha devolvida para correção.</p>
        {whatsDevolucao && (
          <a href={whatsDevolucao} target="_blank" rel="noopener noreferrer" className="btn-primary inline-block px-4 py-2 text-sm">
            Avisar no WhatsApp o que corrigir
          </a>
        )}
      </div>
    );
  }
  if (status !== "ENVIADA") return null;

  return (
    <div className="card space-y-4 p-5">
      <h2 className="font-bold">Conferência da secretaria</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[16rem] flex-1 text-sm">
          Núcleo
          <select value={nucleoEscolhido} onChange={(e) => setNucleo(e.target.value)} className="input mt-1 w-full">
            <option value="">Escolha o núcleo</option>
            {nucleo && !(NUCLEOS as readonly string[]).includes(nucleo) && <option value={nucleo}>{nucleo}</option>}
            {NUCLEOS.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={pending || !nucleoEscolhido}
          className="btn-primary px-4 py-2 text-sm"
          onClick={() =>
            start(async () => {
              const r = await confirmarFichaOnlineAction(id, nucleoEscolhido);
              if ("error" in r && r.error) setErro(r.error);
              else setFeito("confirmada");
            })
          }
        >
          Confirmar inscrição
        </button>
        <button type="button" className="qd-btn qd-btn-ghost text-sm" onClick={() => setDevolvendo((d) => !d)}>
          Devolver para correção
        </button>
      </div>
      {devolvendo && (
        <div className="space-y-2">
          <label className="block text-sm">
            O que precisa ser corrigido?
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} className="input mt-1 w-full" />
          </label>
          <button
            type="button"
            disabled={pending || !motivo.trim()}
            className="qd-btn qd-btn-ghost text-sm"
            onClick={() =>
              start(async () => {
                const r = await devolverFichaOnlineAction(id, motivo);
                if ("error" in r && r.error) setErro(r.error);
                else setFeito("devolvida");
              })
            }
          >
            Devolver
          </button>
        </div>
      )}
      {erro && <p className="text-sm text-[var(--signal)]">{erro}</p>}
      <p className="text-xs text-[var(--ink-soft)]/70">
        Confirmar cria (ou atualiza) a ficha de mesmo número em Fichas (Neocampistas), com situação PENDENTE até o pagamento, e abre a
        mensagem de confirmação para enviar no WhatsApp.
      </p>
    </div>
  );
}

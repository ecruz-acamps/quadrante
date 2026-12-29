"use client";

import { useState, useTransition } from "react";
import { enviarKd, identificarServoKd } from "@/lib/actionsKd";
import type { Publico } from "@/lib/kdRegras";
import type { PerguntaForm } from "@/lib/servirRespostas";
import { PerguntaCampo } from "@/app/servir/[slug]/ServirForm";

type Identificado = { passe: string; primeiroNome: string; publico: Publico };

function Erro({ texto }: { texto?: string | null }) {
  return texto ? (
    <p role="alert" className="text-[var(--signal)] text-sm">
      {texto}
    </p>
  ) : null;
}

export default function KdForm({ missaoId, perguntas }: { missaoId: number; perguntas: Record<Publico, PerguntaForm[]> }) {
  const [quem, setQuem] = useState<Identificado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviado, setEnviado] = useState(false);
  const [pending, startTransition] = useTransition();

  function identificar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await identificarServoKd(null, dados);
      if ("ok" in r && r.ok) {
        setErro(null);
        setQuem({ passe: r.passe, primeiroNome: r.primeiroNome, publico: r.publico });
      } else setErro(r.error ?? "Não foi possível continuar.");
    });
  }

  // envio por onSubmit (e não por action=) para o React não limpar os campos quando há erro de validação
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await enviarKd(null, dados);
      if ("ok" in r && r.ok) setEnviado(true);
      else {
        setErro(r.error ?? "Não foi possível enviar.");
        setErros(("erros" in r && r.erros) || {});
      }
    });
  }

  if (enviado) {
    return (
      <div className="card p-6 text-center space-y-2" role="status">
        <p className="text-[0.65rem] uppercase tracking-[0.3em] text-[var(--sky)]">Resposta recebida</p>
        <h2 className="font-[var(--font-spectral)] text-2xl text-[var(--ink)]">Obrigado, {quem?.primeiroNome}!</h2>
        <p className="text-sm text-[var(--ink-soft)]/80">Sua resposta ajuda a preparar a próxima missão.</p>
      </div>
    );
  }

  if (!quem) {
    return (
      <form onSubmit={identificar} className="card p-6 space-y-5">
        <input type="hidden" name="missaoId" value={missaoId} />
        <label className="block text-sm">
          <span className="text-[var(--ink)] font-medium block">Seu nome completo *</span>
          <input name="nome" required minLength={5} maxLength={120} autoComplete="name" className="input mt-1" />
        </label>
        <label className="block text-sm">
          <span className="text-[var(--ink)] font-medium block">Os 4 últimos números do seu celular *</span>
          <input
            name="final"
            required
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            autoComplete="off"
            placeholder="0000"
            className="input mt-1 w-28 tracking-[0.3em]"
          />
          <span className="text-xs text-[var(--ink-soft)]/70">
            O mesmo celular que você usou para servir nesta missão. Serve só para conferir que é você.
          </span>
        </label>
        <Erro texto={erro} />
        <button disabled={pending} className="btn-primary w-full py-2.5">
          {pending ? "Conferindo..." : "Continuar"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={enviar} className="card p-6 space-y-5">
      <input type="hidden" name="missaoId" value={missaoId} />
      <input type="hidden" name="passe" value={quem.passe} />
      <p className="text-sm text-[var(--ink)]">
        Olá, <strong>{quem.primeiroNome}</strong>! {quem.publico === "LIDERES" ? "Este é o KD dos líderes." : "Este é o KD dos servos."}
      </p>
      {perguntas[quem.publico].map((p) => (
        <PerguntaCampo key={p.id} p={p} erro={erros[`p_${p.id}`]} />
      ))}
      <Erro texto={erro} />
      <button disabled={pending} className="btn-primary w-full py-2.5">
        {pending ? "Enviando..." : "Enviar"}
      </button>
    </form>
  );
}

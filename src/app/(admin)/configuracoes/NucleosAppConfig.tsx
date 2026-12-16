"use client";

import { useState, useTransition } from "react";
import { desligarNucleosAction, gerarChaveNucleosAction, type EstadoNucleosApp } from "./actionsNucleos";

export default function NucleosAppConfig({ ligado }: { ligado: boolean }) {
  const [estado, setEstado] = useState<EstadoNucleosApp>(null);
  const [ocupado, iniciar] = useTransition();
  const [copiada, setCopiada] = useState(false);

  return (
    <div className="card p-4 space-y-3">
      <p className="text-sm text-[var(--ink-soft)]/80">
        O <strong>app dos núcleos</strong> é um sistema à parte, com uma conta para cada pessoa do núcleo. Ele não guarda
        fichas: pede aqui, na hora, as fichas online do núcleo de cada conta (situação, ficha completa com selfie e PDF,
        cartões com contra-senha), troca contra-senha de quem perdeu e marca desistência, que libera o número com a mesma
        contra-senha. Cada ação dele avisa no Discord (Mudanças no Quadrante) com o nome de quem fez.
      </p>
      <p className="text-xs text-[var(--ink-soft)]/70">
        Gere a chave e cole no app dos núcleos (arquivo .env, QUADRANTE_CHAVE). Gerar de novo troca a chave: a anterior
        para de funcionar na hora.
      </p>
      <p className="text-sm">
        Situação:{" "}
        {ligado || estado?.chave ? (
          <span className="text-[var(--success)] font-medium">ligado</span>
        ) : (
          <span className="text-[var(--ink-soft)]/70">desligado</span>
        )}
      </p>
      {estado?.chave && (
        <div className="space-y-1">
          <code className="block break-all rounded bg-slate-100 p-2 font-mono text-sm text-slate-900">{estado.chave}</code>
          <button
            type="button"
            className="btn-link"
            onClick={() => navigator.clipboard?.writeText(estado.chave!).then(() => setCopiada(true), () => {})}
          >
            {copiada ? "Copiada" : "Copiar"}
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn-primary px-4 py-2"
          disabled={ocupado}
          onClick={() => {
            if (ligado && !confirm("Gerar outra chave? A atual para de funcionar e o app dos núcleos precisa da nova.")) return;
            setCopiada(false);
            iniciar(async () => setEstado(await gerarChaveNucleosAction()));
          }}
        >
          {ligado ? "Gerar outra chave" : "Gerar chave"}
        </button>
        {ligado && (
          <button
            type="button"
            className="btn-link text-[var(--signal)]"
            disabled={ocupado}
            onClick={() => {
              if (!confirm("Desligar o app dos núcleos? Ninguém dos núcleos consegue mais ver as fichas por ele.")) return;
              iniciar(async () => setEstado(await desligarNucleosAction()));
            }}
          >
            Desligar
          </button>
        )}
      </div>
      {estado?.erro && <p className="text-sm text-[var(--signal)]">{estado.erro}</p>}
      {estado?.ok && <p className="text-sm text-[var(--success)]">{estado.ok}</p>}
    </div>
  );
}

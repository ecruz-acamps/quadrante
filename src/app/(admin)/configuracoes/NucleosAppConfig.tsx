"use client";

import { useState, useTransition } from "react";
import { desligarNucleosAction, gerarChaveNucleosAction, salvarEnderecoNucleosAction, type EstadoNucleosApp } from "./actionsNucleos";

export default function NucleosAppConfig({ ligado, endereco }: { ligado: boolean; endereco: string }) {
  const [estado, setEstado] = useState<EstadoNucleosApp>(null);
  const [ocupado, iniciar] = useTransition();
  const [copiada, setCopiada] = useState(false);
  const [url, setUrl] = useState(endereco);

  return (
    <div className="card p-4 space-y-3">
      <p className="text-sm text-[var(--ink-soft)]/80">
        O <strong>app dos núcleos</strong> é um sistema à parte, com uma conta para cada pessoa do núcleo, onde mora a
        ficha online: lá se criam os números de cada núcleo e as contra-senhas, a pessoa preenche e o próprio núcleo
        confere e aprova. Para cá vêm só os números de cada núcleo (Controle por núcleo e fichas de papel) e as fichas
        aprovadas, que entram em Fichas como pendentes, com o PDF no OneDrive. Depois da aprovação, desistência e
        correção são aqui, e o app fica sabendo.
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
              if (!confirm("Desligar o app dos núcleos? Ele para de mandar números e fichas aprovadas para cá.")) return;
              iniciar(async () => setEstado(await desligarNucleosAction()));
            }}
          >
            Desligar
          </button>
        )}
      </div>
      <form
        className="flex flex-wrap items-end gap-2 border-t border-[var(--line)] pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => setEstado(await salvarEnderecoNucleosAction(url)));
        }}
      >
        <label className="text-sm">
          Endereço do app (a ficha antiga daqui manda para lá)
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://nucleos.movimentocampista.com.br" className="input mt-1 w-80 max-w-full" />
        </label>
        <button className="qd-btn qd-btn-ghost text-sm" disabled={ocupado}>
          Salvar endereço
        </button>
      </form>
      {estado?.erro && <p className="text-sm text-[var(--signal)]">{estado.erro}</p>}
      {estado?.ok && <p className="text-sm text-[var(--success)]">{estado.ok}</p>}
    </div>
  );
}

"use client";

import { useActionState, useState, useTransition } from "react";
import { removerDiscordAction, salvarDiscordAction, testarDiscordAction, type EstadoDiscord } from "./actionsDiscord";

export default function DiscordConfig({ atual }: { atual: string | null }) {
  const [estado, salvar, salvando] = useActionState(salvarDiscordAction, null);
  const [url, setUrl] = useState(""); // controlado: um erro não apaga o que foi colado
  const [outro, setOutro] = useState<EstadoDiscord>(null);
  const [ocupado, iniciar] = useTransition();
  const msg = outro ?? estado;

  return (
    <div className="card p-4 space-y-3">
      <p className="text-sm text-[var(--ink-soft)]/80">
        Cada erro do sistema (o mesmo que vai para o Sentry) também chega como mensagem num canal do Discord. O mesmo erro
        só é avisado uma vez a cada 10 minutos, e as repetições aparecem contadas no aviso seguinte.
      </p>
      <p className="text-xs text-[var(--ink-soft)]/70">
        No Discord: <strong>Configurações do canal › Integrações › Webhooks › Novo webhook › Copiar URL do webhook</strong>, e cole abaixo.
      </p>
      <p className="text-sm">
        Situação:{" "}
        {atual ? (
          <span className="text-[var(--success)] font-medium">ligado ({atual})</span>
        ) : (
          <span className="text-[var(--ink-soft)]/70">desligado</span>
        )}
      </p>
      <form
        action={(fd) => {
          setOutro(null);
          salvar(fd);
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          name="url"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://discord.com/api/webhooks/..."
          aria-label="Link do webhook do Discord"
          autoComplete="off"
          className="input flex-1 min-w-[16rem]"
        />
        <button className="btn-primary px-4 py-2" disabled={salvando || !url.trim()}>
          {salvando ? "Testando..." : atual ? "Trocar e testar" : "Testar e salvar"}
        </button>
      </form>
      {atual && (
        <div className="flex gap-4 text-sm">
          <button
            type="button"
            className="btn-link"
            disabled={ocupado}
            onClick={() => iniciar(async () => setOutro(await testarDiscordAction()))}
          >
            Enviar mensagem de teste
          </button>
          <button
            type="button"
            className="btn-link text-[var(--signal)]"
            disabled={ocupado}
            onClick={() => {
              if (!window.confirm("Desligar os alertas de erro no Discord?")) return;
              iniciar(async () => setOutro(await removerDiscordAction()));
            }}
          >
            Desligar
          </button>
        </div>
      )}
      {msg?.erro && <p className="text-sm text-[var(--signal)]">{msg.erro}</p>}
      {msg?.ok && <p className="text-sm text-[var(--success)]">{msg.ok}</p>}
    </div>
  );
}

"use client";

import { useActionState, useState, useTransition } from "react";
import type { CanalAlerta } from "@/lib/canaisDiscord";
import { removerDiscordAction, salvarDiscordAction, testarDiscordAction, type EstadoDiscord } from "./actionsDiscord";

export type CanalNaTela = {
  id: CanalAlerta;
  nome: string;
  descricao: string;
  atual: string | null; // webhook mascarado
  destino: string | null; // sem canal próprio: nome do canal que recebe no lugar
};

function Canal({ c }: { c: CanalNaTela }) {
  const [estado, salvar, salvando] = useActionState(salvarDiscordAction.bind(null, c.id), null);
  const [url, setUrl] = useState(""); // controlado: um erro não apaga o que foi colado
  const [outro, setOutro] = useState<EstadoDiscord>(null);
  const [ocupado, iniciar] = useTransition();
  const msg = outro ?? estado;

  return (
    <div className="card p-4 space-y-2" data-canal={c.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium text-[var(--ink)]">{c.nome}</h3>
        {c.atual ? (
          <span className="text-xs text-[var(--success)] font-medium">ligado ({c.atual})</span>
        ) : c.destino ? (
          <span className="text-xs text-[var(--ink-soft)]/70">sem canal próprio: vai para “{c.destino}”</span>
        ) : (
          <span className="text-xs text-[var(--signal)]">desligado: ninguém recebe</span>
        )}
      </div>
      <p className="text-xs text-[var(--ink-soft)]/80">{c.descricao}</p>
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
          aria-label={`Webhook do canal ${c.nome}`}
          autoComplete="off"
          className="input flex-1 min-w-[16rem]"
        />
        <button className="btn-primary px-4 py-2" disabled={salvando || !url.trim()}>
          {salvando ? "Testando..." : c.atual ? "Trocar e testar" : "Testar e salvar"}
        </button>
      </form>
      {c.atual && (
        <div className="flex gap-4 text-sm">
          <button
            type="button"
            className="btn-link"
            disabled={ocupado}
            onClick={() => iniciar(async () => setOutro(await testarDiscordAction(c.id)))}
          >
            Enviar mensagem de teste
          </button>
          <button
            type="button"
            className="btn-link text-[var(--signal)]"
            disabled={ocupado}
            onClick={() => {
              if (!window.confirm(`Desligar o canal “${c.nome}”?`)) return;
              iniciar(async () => setOutro(await removerDiscordAction(c.id)));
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

export default function DiscordConfig({ canais }: { canais: CanalNaTela[] }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--ink-soft)]/80">
        Todos os alertas do sistema chegam no Discord, um canal para cada tipo. Para cada canal: no Discord, abra{" "}
        <strong>Configurações do canal › Integrações › Webhooks › Novo webhook › Copiar URL do webhook</strong> e cole
        abaixo. O tipo sem canal próprio vai para “Backup e operação” (ou, sem ele, para “Erros do sistema”).
      </p>
      {canais.map((c) => (
        <Canal key={c.id} c={c} />
      ))}
    </div>
  );
}

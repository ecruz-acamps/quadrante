"use client";

import { useActionState, useState, useTransition } from "react";
import {
  desligarPrefichasAction,
  salvarPrefichasAction,
  sincronizarTodasAction,
  testarPrefichasAction,
  type EstadoPrefichas,
} from "./actionsPrefichas";

export default function PrefichasConfig({ url: urlAtual, temChave }: { url: string; temChave: boolean }) {
  const [estado, salvar, salvando] = useActionState(salvarPrefichasAction, null);
  // controlados: um erro não apaga o que foi digitado
  const [url, setUrl] = useState(urlAtual);
  const [chave, setChave] = useState("");
  const [outro, setOutro] = useState<EstadoPrefichas>(null);
  const [ocupado, iniciar] = useTransition();
  const msg = outro ?? estado;
  const ligada = Boolean(urlAtual && temChave);

  return (
    <div className="card p-4 space-y-3">
      <p className="text-sm text-[var(--ink-soft)]/80">
        Liga o Quadrante ao sistema de pré-fichas (fila de espera): cada missão criada aqui vira um acampamento lá, e o
        botão <strong>QUADRANTE OK - Liberar Evangelização</strong> (Tribos) tira da fila os neocampistas da missão, pelo
        CPF, registrando o acampamento e a tribo.
      </p>
      <p className="text-xs text-[var(--ink-soft)]/70">
        Antes, ligue a integração para este acampamento no <strong>painel central</strong> das pré-fichas (coluna
        Quadrante). Depois gere a chave nas pré-fichas, em <strong>Configurações › Integração com o Quadrante › Gerar chave</strong>.
      </p>
      <p className="text-sm">
        Situação:{" "}
        {ligada ? (
          <span className="text-[var(--success)] font-medium">ligada ({urlAtual})</span>
        ) : (
          <span className="text-[var(--ink-soft)]/70">desligada</span>
        )}
      </p>
      <form
        action={(fd) => {
          setOutro(null);
          salvar(fd);
        }}
        className="space-y-2"
      >
        <label className="block text-sm">
          Endereço das pré-fichas
          <input
            name="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://prefichas.seudominio.com.br"
            autoComplete="off"
            className="input mt-1"
          />
        </label>
        <label className="block text-sm">
          Chave de integração {temChave && <span className="text-xs text-[var(--ink-soft)]/60">(em branco mantém a atual)</span>}
          <input
            name="chave"
            type="password"
            value={chave}
            onChange={(e) => setChave(e.target.value)}
            placeholder={temChave ? "••••••••" : "pfq_..."}
            autoComplete="off"
            className="input mt-1"
          />
        </label>
        <button className="btn-primary px-4 py-2" disabled={salvando || !url.trim() || (!temChave && !chave.trim())}>
          {salvando ? "Testando..." : "Testar e salvar"}
        </button>
      </form>
      {ligada && (
        <div className="flex flex-wrap gap-4 text-sm">
          <button type="button" className="btn-link" disabled={ocupado} onClick={() => iniciar(async () => setOutro(await testarPrefichasAction()))}>
            Testar conexão
          </button>
          <button type="button" className="btn-link" disabled={ocupado} onClick={() => iniciar(async () => setOutro(await sincronizarTodasAction()))}>
            {ocupado ? "Aguarde..." : "Sincronizar todas as missões"}
          </button>
          <button
            type="button"
            className="btn-link text-[var(--signal)]"
            disabled={ocupado}
            onClick={() => {
              if (!window.confirm("Desligar a integração com as pré-fichas?")) return;
              iniciar(async () => setOutro(await desligarPrefichasAction()));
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

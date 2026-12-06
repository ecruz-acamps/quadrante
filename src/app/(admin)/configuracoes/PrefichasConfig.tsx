"use client";

import { useActionState, useState, useTransition } from "react";
import {
  desligarPrefichasAction,
  escolherInicioPrefichasAction,
  salvarPrefichasAction,
  sincronizarTodasAction,
  testarPrefichasAction,
  type EstadoPrefichas,
} from "./actionsPrefichas";

type Props = { url: string; temChave: boolean; missoes: { id: number; nome: string }[]; inicio: number | null };

export default function PrefichasConfig({ url: urlAtual, temChave, missoes, inicio }: Props) {
  const [estado, salvar, salvando] = useActionState(salvarPrefichasAction, null);
  // controlados: um erro não apaga o que foi digitado
  const [url, setUrl] = useState(urlAtual);
  const [chave, setChave] = useState("");
  const [outro, setOutro] = useState<EstadoPrefichas>(null);
  const [ocupado, iniciar] = useTransition();
  const msg = outro ?? estado;
  const ligada = Boolean(urlAtual && temChave);
  const [escolhida, setEscolhida] = useState(inicio ? String(inicio) : "");
  const nomeInicio = missoes.find((m) => m.id === inicio)?.nome;
  const quantas = inicio ? missoes.filter((m) => m.id >= inicio).length : 0;

  return (
    <div className="card p-4 space-y-3">
      <p className="text-sm text-[var(--ink-soft)]/80">
        Liga o Quadrante ao sistema de pré-fichas (fila de espera): cada missão da integração vira um acampamento lá, e o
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
        <div className="rounded border border-[var(--line)] p-3 space-y-2 text-sm">
          <label className="block">
            A partir da missão
            <span className="block text-xs text-[var(--ink-soft)]/70">
              Entram esta missão e as cadastradas depois dela (inclusive as que forem criadas). As anteriores não vão para
              as pré-fichas.
            </span>
            <select value={escolhida} onChange={(e) => setEscolhida(e.target.value)} className="input mt-1 py-1.5">
              <option value="">Escolha a missão…</option>
              {missoes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs">
            {nomeInicio ? (
              <span>
                Hoje: a partir de <strong>{nomeInicio}</strong> ({quantas} {quantas === 1 ? "missão" : "missões"} na integração).
              </span>
            ) : (
              <span className="text-[var(--signal)]">Nenhuma missão escolhida: nada é enviado às pré-fichas.</span>
            )}
          </p>
          <button
            type="button"
            className="btn-primary px-4 py-2"
            disabled={ocupado || !escolhida || escolhida === String(inicio ?? "")}
            onClick={() => {
              const nome = missoes.find((m) => String(m.id) === escolhida)?.nome;
              if (!window.confirm(`Sincronizar com as pré-fichas a partir de "${nome}"? Esta missão e as cadastradas depois dela viram acampamentos lá.`)) return;
              iniciar(async () => setOutro(await escolherInicioPrefichasAction(Number(escolhida))));
            }}
          >
            {ocupado ? "Aguarde..." : "Salvar e sincronizar"}
          </button>
        </div>
      )}
      {ligada && (
        <div className="flex flex-wrap gap-4 text-sm">
          <button type="button" className="btn-link" disabled={ocupado} onClick={() => iniciar(async () => setOutro(await testarPrefichasAction()))}>
            Testar conexão
          </button>
          <button type="button" className="btn-link" disabled={ocupado || !inicio} onClick={() => iniciar(async () => setOutro(await sincronizarTodasAction()))}>
            {ocupado ? "Aguarde..." : "Sincronizar de novo as missões da integração"}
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

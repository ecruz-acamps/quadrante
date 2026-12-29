"use client";

import { useActionState, useState, useTransition } from "react";
import { desligarGovernancaAction, salvarGovernancaAction, type EstadoGovernanca } from "./actionsGovernanca";

export default function GovernancaConfig({ url, temToken, pendentes }: { url: string | null; temToken: boolean; pendentes: number }) {
  const [estado, salvar, salvando] = useActionState(salvarGovernancaAction, null);
  const [outro, setOutro] = useState<EstadoGovernanca>(null);
  const [ocupado, iniciar] = useTransition();
  const msg = outro ?? estado;
  // campos controlados: o React limpa o formulário a cada envio, e um erro não deve apagar o que foi digitado
  const [endereco, setEndereco] = useState(url ?? "");
  const [token, setToken] = useState("");

  return (
    <form
      action={(fd) => {
        setOutro(null);
        salvar(fd);
      }}
      className="card p-4 space-y-3 text-sm"
    >
      <p>
        As respostas do Cadezão são entregues ao <strong>sistema de Governança</strong> (o do estatuto), onde só o Presidente, o
        Coordenador da Associação e o superadmin leem. Lá, o token fica na variável <code>CADEZAO_API_TOKEN</code> (na Vercel ou no
        arquivo <code>.env</code> do servidor próprio); cole aqui o mesmo valor.
      </p>
      <p>
        Situação:{" "}
        {url && temToken ? (
          <span className="font-medium text-[var(--success)]">ligado ({url})</span>
        ) : (
          <span className="text-[var(--signal)]">não configurado</span>
        )}
        {pendentes > 0 && <span> · {pendentes} respostas aguardando entrega</span>}
      </p>
      <label className="flex flex-col gap-1">
        Endereço da Governança
        <input name="url" value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="https://governanca.exemplo.org" className="input" />
        <span className="text-xs text-[var(--ink-soft)]/70">Quando a Governança mudar para o servidor próprio, troque só o endereço.</span>
      </label>
      <label className="flex flex-col gap-1">
        Token do Cadezão
        <input name="token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" placeholder={temToken ? "deixe em branco para manter o atual" : "o mesmo CADEZAO_API_TOKEN da Governança"} className="input" />
      </label>
      {msg?.erro && (
        <p role="alert" className="text-[var(--signal)]">
          {msg.erro}
        </p>
      )}
      {msg?.ok && <p className="text-[var(--success)]">{msg.ok}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={salvando} className="btn-primary px-4 py-2">
          {salvando ? "Testando..." : "Testar e salvar"}
        </button>
        {url && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() => iniciar(async () => setOutro(await desligarGovernancaAction()))}
            className="btn-link px-4 py-2"
          >
            Desligar
          </button>
        )}
      </div>
    </form>
  );
}

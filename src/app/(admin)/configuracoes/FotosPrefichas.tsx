"use client";

import { useState, useTransition } from "react";
import { atualizarFotosAction, type EstadoPrefichas } from "./actionsPrefichas";

type Props = {
  configurada: boolean;
  ultima: { em: string; fotos: number; erro: string | null } | null;
};

// Fotos dos servos vindas das pré-fichas: status da última atualização e botão para atualizar agora
export default function FotosPrefichas({ configurada, ultima }: Props) {
  const [ocupado, iniciar] = useTransition();
  const [estado, setEstado] = useState<EstadoPrefichas>(null);
  const quando = ultima ? new Date(ultima.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;
  return (
    <div className="card p-4 mt-4 space-y-2 text-sm">
      <h3 className="font-medium text-[var(--ink)]">Fotos dos servos</h3>
      <p className="text-[var(--ink-soft)]/80">
        A foto que cada pessoa pôs na conta das pré-fichas aparece no Quadrante de Servos, na ficha da pessoa, no Meu setor e na
        busca do Adicionar servo. A pessoa é encontrada pelo <strong>CPF</strong>; sem CPF aqui, pelo <strong>nome e telefone</strong>{" "}
        (só quando uma única conta casa). Atualiza sozinho a cada 6 horas, quando alguém abre o Quadrante de Servos. Precisa das
        pré-fichas 2.44.0 ou mais nova.
      </p>
      {quando && (
        <p className={ultima?.erro ? "text-[var(--signal)]" : "text-[var(--ink-soft)]"}>
          Última atualização: {quando}
          {ultima?.erro ? ` — falhou: ${ultima.erro}` : ` — ${ultima?.fotos} ${ultima?.fotos === 1 ? "servo com foto" : "servos com foto"}`}
        </p>
      )}
      <button
        type="button"
        className="btn-primary px-4 py-2"
        disabled={!configurada || ocupado}
        onClick={() => iniciar(async () => setEstado(await atualizarFotosAction()))}
      >
        {ocupado ? "Buscando fotos…" : "Atualizar fotos agora"}
      </button>
      {!configurada && <p className="text-[var(--ink-soft)]/70">Conecte as pré-fichas acima para trazer as fotos.</p>}
      {estado?.ok && <p className="text-green-800">{estado.ok}</p>}
      {estado?.erro && <p className="text-[var(--signal)]">{estado.erro}</p>}
    </div>
  );
}

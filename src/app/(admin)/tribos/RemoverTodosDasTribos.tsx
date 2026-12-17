"use client";

import { useActionState, useState } from "react";
import { removerTodosDasTribos } from "@/lib/actions";

// Tira todos os campistas das tribos (para refazer o sorteio). Pede confirmação; os líderes continuam nas tribos.
export default function RemoverTodosDasTribos({
  missaoId,
  quantidade,
  prefichasEnviadas,
}: {
  missaoId: number;
  quantidade: number;
  prefichasEnviadas: boolean;
}) {
  const [state, action, pending] = useActionState(removerTodosDasTribos, null);
  const [confirmando, setConfirmando] = useState(false);

  if (quantidade === 0 && !state) return null;

  return (
    <div className="mb-4">
      {quantidade > 0 &&
        (!confirmando ? (
          <button type="button" onClick={() => setConfirmando(true)} className="qd-btn qd-btn-ghost text-sm text-[var(--signal)]">
            Remover todos das tribos
          </button>
        ) : (
          <form action={action} className="card p-4 flex flex-col gap-3 border-[var(--signal)]/40">
            <input type="hidden" name="missaoId" value={missaoId} />
            <p className="text-sm text-[var(--ink)]">
              Tirar <strong>{quantidade === 1 ? "1 campista" : `${quantidade} campistas`}</strong> das tribos? Todos voltam para
              “Fichas sem tribo”, inclusive os colocados à mão, e as cópias das fichas saem das pastas das cores no OneDrive. Os
              líderes continuam nas tribos. Não dá para desfazer: depois é preciso sortear (ou alocar) de novo.
            </p>
            {prefichasEnviadas && (
              <p className="text-sm text-[var(--signal)]">
                As tribos já foram enviadas às pré-fichas. Depois de sortear de novo, use “Reenviar às pré-fichas”.
              </p>
            )}
            <div className="flex gap-2">
              <button
                className="qd-btn px-4 py-2 text-sm text-white bg-[var(--signal)] hover:opacity-90"
                disabled={pending}
              >
                {pending ? "Removendo..." : "Sim, remover todos"}
              </button>
              <button type="button" onClick={() => setConfirmando(false)} className="btn-link text-sm" disabled={pending}>
                Cancelar
              </button>
            </div>
          </form>
        ))}
      {state?.error && <p className="text-sm text-[var(--signal)] mt-2">{state.error}</p>}
      {state?.ok && (
        <p className="text-sm text-[var(--ink)] mt-2">
          {state.removidas === 1 ? "1 campista saiu" : `${state.removidas} campistas saíram`} das tribos. Agora é só sortear de novo.
        </p>
      )}
    </div>
  );
}

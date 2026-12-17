"use client";

import { useActionState } from "react";
import { adicionarLiderTribo } from "@/lib/actions";

// Adicionar líder à tribo. O servidor recusa o líder que conhece um neocampista que já está nesta tribo
// (alerta de parentesco/amizade em Fichas) e o motivo aparece aqui.
export default function AdicionarLiderForm({
  triboId,
  servos,
  temLideres,
}: {
  triboId: number;
  servos: { id: number; nome: string }[];
  temLideres: boolean;
}) {
  const [state, action, pending] = useActionState(adicionarLiderTribo, null);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="triboId" value={triboId} />
      <span className="flex gap-2">
        <select name="servoId" className="input py-1 text-xs flex-1" required disabled={pending}>
          <option value="">{temLideres ? "Adicionar líder..." : "Nenhum servo no setor LÍDERES"}</option>
          {servos.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </select>
        <button className="btn-primary text-xs px-3" disabled={pending}>
          +
        </button>
      </span>
      {state?.error && <span className="text-xs text-[var(--signal)]">{state.error}</span>}
    </form>
  );
}

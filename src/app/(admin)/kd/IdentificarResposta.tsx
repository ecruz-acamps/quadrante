"use client";

import { useState, useTransition } from "react";
import { identificarRespostaKd } from "@/lib/actionsKd";

// só o SUPER vê este botão; cada identificação fica registrada com o motivo
export default function IdentificarResposta({ respostaId }: { respostaId: number }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [quem, setQuem] = useState<{ nome: string; celular: string | null; setor: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (quem) {
    return (
      <p className="text-xs rounded bg-[var(--amber-soft)] border border-[var(--amber)]/40 px-2 py-1 mt-1">
        Respondido por <strong>{quem.nome}</strong> ({quem.setor}
        {quem.celular ? ` · ${quem.celular}` : ""}). Identificação registrada.
      </p>
    );
  }
  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="btn-link text-xs">
        Identificar
      </button>
    );
  }
  return (
    <div className="mt-1 space-y-1">
      <label className="block text-xs">
        <span className="font-medium">Por que precisa identificar quem escreveu? (fica registrado)</span>
        <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={500} className="input mt-1 text-xs" />
      </label>
      {erro && (
        <p role="alert" className="text-[var(--signal)] text-xs">
          {erro}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await identificarRespostaKd(respostaId, motivo);
              if ("ok" in r && r.ok) setQuem({ nome: r.nome, celular: r.celular, setor: r.setor });
              else setErro(r.error ?? "Não foi possível identificar.");
            })
          }
          className="btn-primary px-3 py-1 text-xs"
        >
          {pending ? "Identificando..." : "Identificar"}
        </button>
        <button type="button" onClick={() => setAberto(false)} className="btn-link text-xs">
          Cancelar
        </button>
      </div>
    </div>
  );
}

"use client";

import { useTransition } from "react";
import { moverOrdemServo } from "@/lib/actions";

// Setas ▲▼ no Quadrante de Servos: mudam a posição do servo no setor (dentro da mesma função). É a ordem que o
// coordenador vê em "Meu setor" e que sai nas exportações.
export default function OrdemServo({ servoId, nome, podeSubir, podeDescer }: { servoId: number; nome: string; podeSubir: boolean; podeDescer: boolean }) {
  const [pendente, iniciar] = useTransition();
  const mover = (direcao: "subir" | "descer") =>
    iniciar(async () => {
      const r = await moverOrdemServo(servoId, direcao);
      if ("error" in r && r.error) alert(r.error);
    });
  const botao = "flex h-4 w-5 items-center justify-center rounded text-[0.6rem] leading-none text-[#8a92a8] hover:bg-[#eef0f5] hover:text-[var(--ink)] disabled:opacity-25 disabled:hover:bg-transparent";
  return (
    <span className={`flex shrink-0 flex-col ${pendente ? "opacity-50" : ""}`}>
      <button type="button" className={botao} disabled={!podeSubir || pendente} onClick={() => mover("subir")} title="Subir na ordem do setor" aria-label={`Subir ${nome} na ordem do setor`}>
        ▲
      </button>
      <button type="button" className={botao} disabled={!podeDescer || pendente} onClick={() => mover("descer")} title="Descer na ordem do setor" aria-label={`Descer ${nome} na ordem do setor`}>
        ▼
      </button>
    </span>
  );
}

"use client";

import { useState } from "react";
import { FUNCOES } from "@/lib/constants";
import PopupCoordenacao from "./PopupCoordenacao";

// select de Função do formulário de servo; ao escolher COORDENADOR para quem ainda serve em outra missão
// em andamento, mostra o pop-up (não bloqueia: "Voltar" devolve a função anterior)
export default function FuncaoSelect({
  valorInicial,
  className,
  avisoCoordenacao,
}: {
  valorInicial: string;
  className: string;
  avisoCoordenacao?: { nome: string; missoes: string[] };
}) {
  const [valor, setValor] = useState(valorInicial);
  const [anterior, setAnterior] = useState<string | null>(null);
  return (
    <>
      <select
        name="funcao"
        value={valor}
        onChange={(e) => {
          if (e.target.value === "COORDENADOR" && avisoCoordenacao?.missoes.length) setAnterior(valor);
          setValor(e.target.value);
        }}
        className={className}
      >
        {FUNCOES.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      {anterior !== null && avisoCoordenacao && (
        <PopupCoordenacao
          nome={avisoCoordenacao.nome}
          missoes={avisoCoordenacao.missoes}
          textoContinuar="Manter como coordenador"
          textoVoltar="Voltar e escolher outro servo"
          onContinuar={() => setAnterior(null)}
          onVoltar={() => {
            setValor(anterior);
            setAnterior(null);
          }}
        />
      )}
    </>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import { linkWhatsapp } from "@/lib/chamado";

const semAssinatura = () => () => {};

// o link do Cadezão precisa do endereço pelo qual o Quadrante está aberto (o mesmo que os servos vão usar)
export default function CobrarWhatsapp({ nome, celular, missaoNome, caminho }: { nome: string; celular: string | null; missaoNome: string; caminho: string }) {
  const origem = useSyncExternalStore(semAssinatura, () => window.location.origin, () => "");
  const primeiro = nome.split(" ")[0];
  const href = linkWhatsapp(
    celular,
    `Olá, ${primeiro}! Obrigado por servir no ${missaoNome}. Ainda falta a sua resposta no Cadezão (avaliação individual do servo, confidencial): ${origem}${caminho}\nPara entrar, use o seu nome completo e os 4 últimos números do celular.`
  );
  if (!href) return <span className="text-xs text-[var(--ink-soft)]/60">sem celular</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="btn-link text-xs">
      WhatsApp
    </a>
  );
}

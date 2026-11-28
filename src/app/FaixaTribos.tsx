import { COR_TRIBO_HEX } from "@/lib/constants";

// Faixa fina com as cores do anel da logo (as cores das tribos), na ordem em que aparecem no anel.
const ORDEM = ["TRIBO MARROM", "TRIBO AZUL", "TRIBO PRETA", "TRIBO VERMELHA", "TRIBO VERDE", "TRIBO AMARELA", "TRIBO ROXA", "TRIBO LARANJA"];

export default function FaixaTribos({ className = "h-1" }: { className?: string }) {
  return (
    <div className={`flex w-full shrink-0 ${className}`} aria-hidden>
      {ORDEM.map((t) => (
        <span key={t} className="flex-1" style={{ background: COR_TRIBO_HEX[t] }} />
      ))}
    </div>
  );
}

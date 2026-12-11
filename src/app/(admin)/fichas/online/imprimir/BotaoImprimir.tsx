"use client";

export default function BotaoImprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary px-4 py-2 text-sm">
      Imprimir
    </button>
  );
}

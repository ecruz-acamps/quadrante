"use client";

import { useEffect, useState } from "react";

// Avatar do servo: a foto vinda das pré-fichas (clique para ampliar) ou as iniciais do nome quando não há foto.
export function iniciaisNome(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export default function FotoPessoa({
  pessoaId,
  nome,
  versao,
  tamanho = 36,
  ampliar = true,
}: {
  pessoaId: number;
  nome: string;
  versao: string | null | undefined;
  tamanho?: number;
  ampliar?: boolean;
}) {
  const [aberta, setAberta] = useState(false);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    if (!aberta) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setAberta(false);
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberta]);

  const estilo = { width: tamanho, height: tamanho };
  if (!versao || falhou) {
    return (
      <span
        style={{ ...estilo, fontSize: Math.max(10, Math.round(tamanho / 3)) }}
        className="flex shrink-0 items-center justify-center rounded-full bg-[#eef1f8] font-semibold text-[var(--ink)]"
        aria-hidden="true"
      >
        {iniciaisNome(nome)}
      </span>
    );
  }
  const src = `/api/pessoas/${pessoaId}/foto?v=${encodeURIComponent(versao)}`;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element -- foto protegida servida pela própria API, sem otimização
    <img
      src={src}
      alt={`Foto de ${nome}`}
      style={estilo}
      loading="lazy"
      onError={() => setFalhou(true)}
      className="shrink-0 rounded-full object-cover ring-1 ring-black/10"
    />
  );
  if (!ampliar) return img;
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} title={`Ver a foto de ${nome}`} className="shrink-0 rounded-full">
        {img}
      </button>
      {aberta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto de ${nome}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setAberta(false)}
        >
          <figure className="max-w-sm text-center" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`Foto de ${nome}`} className="mx-auto max-h-[70vh] w-auto rounded-2xl object-contain shadow-2xl" />
            <figcaption className="mt-3 text-sm font-medium text-white">{nome}</figcaption>
            <button type="button" onClick={() => setAberta(false)} className="mt-3 rounded-lg bg-white/15 px-4 py-1.5 text-sm text-white hover:bg-white/25">
              Fechar
            </button>
          </figure>
        </div>
      )}
    </>
  );
}

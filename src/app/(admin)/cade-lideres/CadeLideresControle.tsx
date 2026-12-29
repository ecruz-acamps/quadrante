"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { definirCadeLideresAberto } from "@/lib/actionsCadeLideres";
import { linkWhatsapp } from "@/lib/chamado";

const semAssinatura = () => () => {};
const useOrigem = () => useSyncExternalStore(semAssinatura, () => window.location.origin, () => "");

export function AbrirFechar({ missaoId, aberto }: { missaoId: number; aberto: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => definirCadeLideresAberto(missaoId, !aberto))}
      className={aberto ? "btn-link px-4 py-2 border border-[var(--line)] rounded" : "btn-primary px-4 py-2"}
    >
      {pending ? "Salvando..." : aberto ? "Fechar o Cade dos líderes" : "Abrir o Cade dos líderes"}
    </button>
  );
}

// link da tribo: copiar e mandar para cada líder do quarteto pelo WhatsApp
export function LinkDaTribo({ caminho, tribo, missaoNome, lideres }: { caminho: string; tribo: string; missaoNome: string; lideres: { nome: string; celular: string | null }[] }) {
  const origem = useOrigem();
  const [copiado, setCopiado] = useState(false);
  const link = `${origem}${caminho}`;
  const texto = (nome: string) =>
    `Olá, ${nome.split(" ")[0]}! Segue o Cade dos líderes da tribo ${tribo} do ${missaoNome}. O quarteto preenche junto, pelo mesmo link, e pode voltar para corrigir: ${link}`;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          } catch {
            /* sem permissão de área de transferência */
          }
        }}
        className="btn-link"
      >
        {copiado ? "Link copiado!" : "Copiar link"}
      </button>
      <a href={caminho} target="_blank" rel="noreferrer" className="btn-link">
        Abrir
      </a>
      {lideres.map((l) => {
        const wa = linkWhatsapp(l.celular, texto(l.nome));
        return wa ? (
          <a key={l.nome} href={wa} target="_blank" rel="noreferrer" className="btn-link" title={`Mandar o link para ${l.nome} no WhatsApp`}>
            WhatsApp {l.nome.split(" ")[0]}
          </a>
        ) : null;
      })}
    </div>
  );
}

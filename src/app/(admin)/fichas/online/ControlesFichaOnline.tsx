"use client";

import { useActionState, useState, useTransition } from "react";
import { gerarFichasOnlineAction, publicarFichaOnlineAction } from "@/lib/actionsFichaOnline";
import { NUCLEOS } from "@/lib/nucleos";

export function PublicarFichaOnline({ missaoId, publicada, podeMudar, link }: { missaoId: number; publicada: boolean; podeMudar: boolean; link: string }) {
  const [pending, start] = useTransition();
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${publicada ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-700"}`}>
          {publicada ? "Ficha online aberta" : "Ficha online fechada"}
        </span>
        {podeMudar && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await publicarFichaOnlineAction(missaoId, !publicada);
                setErro("error" in r && r.error ? r.error : "");
              })
            }
            className={publicada ? "qd-btn qd-btn-ghost text-sm" : "btn-primary px-4 py-2 text-sm"}
          >
            {publicada ? "Fechar a ficha online" : "Abrir a ficha online"}
          </button>
        )}
        {erro && <span className="text-sm text-[var(--signal)]">{erro}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-[var(--ink-soft)]">Endereço para os neocampistas:</span>
        <code className="rounded bg-[var(--paper)] px-2 py-1 text-xs">{link}</code>
        <button
          type="button"
          className="btn-link text-xs"
          onClick={() => navigator.clipboard?.writeText(link).then(() => {
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          })}
        >
          {copiado ? "Copiado!" : "Copiar"}
        </button>
      </div>
    </div>
  );
}

export function GerarContraSenhas({ missaoId, proximo }: { missaoId: number; proximo: number }) {
  const [estado, acao, pending] = useActionState(gerarFichasOnlineAction, null);
  return (
    <form action={acao} className="card flex flex-wrap items-end gap-3 p-4">
      <input type="hidden" name="missaoId" value={missaoId} />
      <label className="text-sm">
        De nº
        <input name="de" type="number" min={1} defaultValue={proximo} required className="input mt-1 w-24" />
      </label>
      <label className="text-sm">
        até nº
        <input name="ate" type="number" min={1} defaultValue={proximo + 39} required className="input mt-1 w-24" />
      </label>
      <label className="min-w-[14rem] flex-1 text-sm">
        Núcleo que vai receber (opcional)
        <select name="nucleo" defaultValue="" className="input mt-1 w-full">
          <option value="">— escolher depois —</option>
          {NUCLEOS.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <button disabled={pending} className="btn-primary px-4 py-2 text-sm">
        {pending ? "Gerando…" : "Gerar contra-senhas"}
      </button>
      {estado && "error" in estado && estado.error && <p className="w-full text-sm text-[var(--signal)]">{estado.error}</p>}
      {estado && "mensagem" in estado && <p className="w-full text-sm text-emerald-800">{estado.mensagem}</p>}
    </form>
  );
}

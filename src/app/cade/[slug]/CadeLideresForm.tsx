"use client";

import { useState, useTransition } from "react";
import { salvarCadeLideres } from "@/lib/actionsCadeLideres";
import { COMUNIDADE, LIMITE_OBSERVACAO, MAX_POS_ENCONTROS, SETORES_INDICACAO } from "@/lib/cadeLideres";

type Campista = { id: number; nome: string; posEncontros: number | null; comunidade: string | null; setores: string[]; observacao: string };

export default function CadeLideresForm({ slug, campistas }: { slug: string; campistas: Campista[] }) {
  const [msg, setMsg] = useState<{ ok?: string; erro?: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // envio por onSubmit (e não por action=) para o React não limpar os campos
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await salvarCadeLideres(null, dados);
      setMsg("ok" in r && r.ok ? { ok: `Salvo: ${r.salvos} de ${r.total} campistas avaliados. Dá para voltar e corrigir enquanto estiver aberto.` } : { erro: r.error ?? "Não foi possível salvar." });
    });
  }

  return (
    <form onSubmit={enviar} className="space-y-3">
      <input type="hidden" name="slug" value={slug} />
      <div className="card p-4 text-sm text-[var(--ink)]">
        Para cada campista da tribo, marque quantos pós-encontros ele participou, se participa da comunidade (pastorais e
        movimentos) e em quais setores ele poderia servir. Salve quando quiser: dá para voltar e continuar depois.
      </div>
      {campistas.map((c, i) => (
        <fieldset key={c.id} className="card p-4 space-y-3">
          <legend className="sr-only">{c.nome}</legend>
          <p className="font-medium text-[var(--ink)]">
            <span className="text-[var(--ink-soft)]/60 tabular-nums mr-2">{i + 1}.</span>
            {c.nome}
          </p>
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <label className="block">
              <span className="text-[var(--ink-soft)] block">Participou de quantos pós-encontros?</span>
              <select name={`pe_${c.id}`} defaultValue={c.posEncontros ?? ""} className="input mt-1 w-32">
                <option value="">—</option>
                {Array.from({ length: MAX_POS_ENCONTROS + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n} de {MAX_POS_ENCONTROS}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <span className="text-[var(--ink-soft)] block">Participa da comunidade (pastorais e movimentos)?</span>
              <div className="flex gap-4 mt-2">
                {COMUNIDADE.map((o) => (
                  <label key={o.valor} className="flex items-center gap-1.5">
                    <input type="radio" name={`co_${c.id}`} value={o.valor} defaultChecked={c.comunidade === o.valor} />
                    {o.nome}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div className="text-sm">
            <span className="text-[var(--ink-soft)] block mb-1">Poderia servir em:</span>
            <div className="flex flex-wrap gap-1.5">
              {SETORES_INDICACAO.map((s) => (
                <label key={s} className="flex items-center gap-1.5 rounded-full border border-[var(--line)] px-3 py-1 has-[:checked]:border-[var(--sky)] has-[:checked]:bg-[var(--sky)]/10 cursor-pointer">
                  <input type="checkbox" name={`se_${c.id}`} value={s} defaultChecked={c.setores.includes(s)} className="accent-[var(--sky)]" />
                  {s}
                </label>
              ))}
            </div>
          </div>
          <label className="block text-sm">
            <span className="text-[var(--ink-soft)] block">Observação</span>
            <input name={`ob_${c.id}`} defaultValue={c.observacao} maxLength={LIMITE_OBSERVACAO} className="input mt-1" />
          </label>
        </fieldset>
      ))}
      <div className="sticky bottom-0 bg-[var(--ink)] py-3 space-y-2">
        {msg?.erro && (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-[var(--signal)]">
            {msg.erro}
          </p>
        )}
        {msg?.ok && (
          <p role="status" className="rounded bg-[var(--paper)] p-2 text-sm text-[var(--ink)]">
            {msg.ok}
          </p>
        )}
        <button disabled={pending} className="btn-primary w-full py-2.5">
          {pending ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </form>
  );
}

"use client";

import { Fragment, useRef, useState, useTransition, type ReactNode } from "react";
import { perguntarAssistente } from "@/lib/actionsAssistente";
import type { Consulta, RespostaAssistente } from "@/lib/assistenteGemini";

type Item = { pergunta: string; r: RespostaAssistente };

const EXEMPLOS = [
  "Quantos neocampistas tem a missão ativa, por tribo?",
  "Quais setores tiveram mais desistências nas últimas 3 missões?",
  "Quem serviu em mais missões? Mostre os 10 primeiros.",
  "Quantas pessoas de Palhoça serviram no último Sênior?",
];

// **negrito**, listas com "- " / "1. " e parágrafos; sem HTML vindo de fora
function negrito(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
}
function Texto({ texto }: { texto: string }) {
  const blocos = texto.split(/\n{2,}/);
  return (
    <div className="space-y-2">
      {blocos.map((b, i) => {
        const linhas = b.split("\n");
        if (linhas.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc pl-5 space-y-0.5">
              {linhas.map((l, j) => (
                <li key={j}>{negrito(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {negrito(b)}
          </p>
        );
      })}
    </div>
  );
}

function csv(c: Consulta) {
  const r = c.resultado!;
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const texto = [r.colunas, ...r.linhas].map((l) => l.map(esc).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + texto], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "consulta.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function Tabela({ c, aberta }: { c: Consulta; aberta: boolean }) {
  return (
    <details open={aberta} className="rounded-lg border border-[var(--line)] bg-white">
      <summary className="cursor-pointer px-3 py-2 text-xs text-[var(--ink-soft)]">
        <span className="font-medium text-[var(--ink)]">{c.objetivo || "Consulta"}</span>
        {c.resultado && (
          <span>
            {" "}
            · {c.resultado.total} {c.resultado.total === 1 ? "linha" : "linhas"}
            {c.resultado.truncado && " (mostrando as primeiras)"}
          </span>
        )}
        {c.erro && <span className="text-[var(--signal)]"> · erro: {c.erro}</span>}
      </summary>
      <div className="border-t border-[var(--line)] px-3 py-2 space-y-2">
        <pre className="whitespace-pre-wrap break-words rounded bg-[var(--paper)] p-2 text-[0.7rem] leading-snug">{c.sql}</pre>
        {c.resultado && c.resultado.total > 0 && (
          <>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-xs">
                <thead className="qd-thead sticky top-0">
                  <tr>
                    {c.resultado.colunas.map((col, i) => (
                      <th key={i} className="text-left px-2 py-1 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {c.resultado.linhas.map((l, i) => (
                    <tr key={i}>
                      {l.map((v, j) => (
                        <td key={j} className="px-2 py-1 align-top">
                          {v == null ? <span className="text-[var(--ink-soft)]/50">—</span> : String(v)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" className="btn-link text-xs" onClick={() => csv(c)}>
              Baixar CSV
            </button>
          </>
        )}
      </div>
    </details>
  );
}

export default function Assistente() {
  const [itens, setItens] = useState<Item[]>([]);
  const [pergunta, setPergunta] = useState("");
  const [pendente, iniciar] = useTransition();
  const fim = useRef<HTMLDivElement>(null);

  const enviar = (texto: string) => {
    const t = texto.trim();
    if (!t || pendente) return;
    const historico = itens.filter((i) => "resposta" in i.r).map((i) => ({ pergunta: i.pergunta, resposta: (i.r as { resposta: string }).resposta }));
    setPergunta("");
    iniciar(async () => {
      let r: RespostaAssistente;
      try {
        r = await perguntarAssistente(t, historico);
      } catch {
        r = { erro: "Não foi possível falar com o servidor. Tente de novo.", consultas: [] };
      }
      setItens((xs) => [...xs, { pergunta: t, r }]);
      setTimeout(() => fim.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
    });
  };

  return (
    <div className="space-y-4">
      {itens.length === 0 && !pendente && (
        <div className="flex flex-wrap gap-2">
          {EXEMPLOS.map((e) => (
            <button key={e} type="button" onClick={() => enviar(e)} className="rounded-full border border-[var(--line)] bg-white px-3 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
              {e}
            </button>
          ))}
        </div>
      )}

      {itens.map((it, i) => (
        <div key={i} className="space-y-2">
          <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--ink)] px-4 py-2 text-sm text-white">{it.pergunta}</p>
          <div className="card px-4 py-3 text-sm space-y-3">
            {"erro" in it.r ? <p className="text-[var(--signal)]">{it.r.erro}</p> : <Texto texto={it.r.resposta} />}
            {it.r.consultas.length > 0 && (
              <div className="space-y-2">
                {it.r.consultas.map((c, j) => (
                  <Tabela key={j} c={c} aberta={j === it.r.consultas.length - 1 && !c.erro} />
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
      {pendente && <p className="card px-4 py-3 text-sm text-[var(--ink-soft)]/70">Consultando o banco…</p>}
      <div ref={fim} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(pergunta);
        }}
        className="sticky bottom-0 flex gap-2 bg-[var(--paper)] py-3"
      >
        <textarea
          value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              enviar(pergunta);
            }
          }}
          rows={2}
          maxLength={2000}
          placeholder="Pergunte sobre os dados (Enter envia, Shift+Enter quebra a linha)"
          aria-label="Pergunta para o assistente"
          className="input flex-1 resize-y text-sm"
        />
        <button className="btn-primary px-4 py-2 text-sm self-end" disabled={pendente || !pergunta.trim()}>
          Perguntar
        </button>
        {itens.length > 0 && (
          <button type="button" className="btn-link text-xs self-end" disabled={pendente} onClick={() => setItens([])}>
            Nova conversa
          </button>
        )}
      </form>
    </div>
  );
}

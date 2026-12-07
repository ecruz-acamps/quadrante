"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { colocarNaGeladeira, tirarDaGeladeira } from "@/lib/actionsGeladeira";
import { MENSAGEM_DIRETOR, dataBR } from "@/lib/geladeiraRegras";

type Registro = { id: number; ate: string; motivo: string; solicitadoPor: string | null; colocadaPor: string; colocadaEm: string; retiradaEm: string | null; retiradaPor: string | null };

export default function GeladeiraPainel({
  pessoaId,
  nome,
  ativa,
  historico,
  podeColocar,
  podeTirar,
  hoje,
}: {
  pessoaId: number;
  nome: string;
  ativa: { id: number; ate: string; motivo: string | null; solicitadoPor: string | null; colocadaPor: string | null } | null;
  historico: Registro[] | null; // só SUPER e ADMIN
  podeColocar: boolean;
  podeTirar: boolean;
  hoje: string;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [ate, setAte] = useState("");
  const [motivo, setMotivo] = useState("");
  const [solicitadoPor, setSolicitadoPor] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function colocar() {
    setErro("");
    setEnviando(true);
    const r = await colocarNaGeladeira(pessoaId, ate, motivo, solicitadoPor).catch(() => ({ erro: "Falha na conexão. Tente de novo." }));
    setEnviando(false);
    if ("erro" in r) return setErro(r.erro);
    setAberto(false);
    setAte("");
    setMotivo("");
    setSolicitadoPor("");
    router.refresh();
  }

  async function tirar() {
    if (!ativa || !window.confirm(`Tirar ${nome} da geladeira agora (antes de ${dataBR(ativa.ate)})?`)) return;
    setEnviando(true);
    const r = await tirarDaGeladeira(ativa.id).catch(() => ({ erro: "Falha na conexão." }));
    setEnviando(false);
    if ("erro" in r) window.alert(r.erro);
    else router.refresh();
  }

  return (
    <div className={`card p-4 mb-6 ${ativa ? "border border-sky-300 bg-sky-50/60" : ""}`} id="geladeira">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          {ativa ? (
            <>
              <p className="font-semibold text-sky-900">🧊 Na geladeira até {dataBR(ativa.ate)}</p>
              <p className="text-[var(--ink-soft)]">
                {ativa.motivo ? (
                  <>
                    Motivo: {ativa.motivo}
                    {ativa.solicitadoPor && <span className="text-[var(--ink-soft)]/70"> · solicitado por {ativa.solicitadoPor}</span>}
                    {ativa.colocadaPor && <span className="text-[var(--ink-soft)]/70"> · colocada por {ativa.colocadaPor}</span>}
                  </>
                ) : (
                  MENSAGEM_DIRETOR
                )}
              </p>
              <p className="text-xs text-[var(--ink-soft)]/70 mt-1">
                Até lá, adicionar como servo em qualquer missão pede o código de liberação do Discord.
              </p>
            </>
          ) : (
            <p className="text-[var(--ink-soft)]/80">Geladeira: não está.</p>
          )}
        </div>
        <div className="flex gap-3 text-sm">
          {!ativa && podeColocar && (
            <button type="button" onClick={() => setAberto(true)} className="qd-btn qd-btn-ghost">
              🧊 Colocar na geladeira
            </button>
          )}
          {ativa && podeTirar && (
            <>
              <button type="button" onClick={() => setAberto(true)} className="btn-link">
                Mudar data ou motivo
              </button>
              <button type="button" onClick={tirar} disabled={enviando} className="btn-link text-[var(--signal)]">
                Tirar da geladeira
              </button>
            </>
          )}
        </div>
      </div>

      {historico && historico.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer text-[var(--ink-soft)]/80">Histórico da geladeira ({historico.length})</summary>
          <ul className="mt-2 space-y-1">
            {historico.map((h) => (
              <li key={h.id}>
                Até {dataBR(h.ate)} · {h.motivo}
                {h.solicitadoPor ? ` · solicitado por ${h.solicitadoPor}` : ""} · colocada por {h.colocadaPor} em {new Date(h.colocadaEm).toLocaleDateString("pt-BR")}
                {h.retiradaEm
                  ? ` · tirada por ${h.retiradaPor} em ${new Date(h.retiradaEm).toLocaleDateString("pt-BR")}`
                  : h.ate < hoje
                    ? " · terminou no prazo"
                    : ""}
              </li>
            ))}
          </ul>
        </details>
      )}

      {aberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !enviando) setAberto(false);
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="geladeira-titulo" className="card w-full max-w-md p-5 space-y-4">
            <div>
              <p id="geladeira-titulo" className="font-medium text-[var(--ink)]">
                🧊 Geladeira
              </p>
              <p className="text-sm text-[var(--ink-soft)]/80">{nome}</p>
            </div>
            <label className="block text-sm">
              Fica na geladeira até (último dia)
              <input type="date" min={hoje} value={ate} onChange={(e) => setAte(e.target.value)} className="input mt-1" />
            </label>
            <label className="block text-sm">
              Motivo
              <textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={1000}
                rows={4}
                className="input w-full mt-1"
                placeholder="Só SUPER e ADMIN veem o motivo. Os demais veem: consulte o diretor espiritual."
              />
            </label>
            <label className="block text-sm">
              Quem solicitou a inclusão
              <input
                value={solicitadoPor}
                onChange={(e) => setSolicitadoPor(e.target.value)}
                maxLength={150}
                className="input mt-1"
                placeholder="Ex.: Padre João, coordenação da missão"
              />
            </label>
            <p className="text-xs text-[var(--ink-soft)]/80">
              Até essa data, adicionar {nome} como servo em qualquer missão pede o código de liberação do Discord. Só o SUPER
              tira da geladeira antes do prazo.
            </p>
            {erro && (
              <p role="alert" className="text-sm text-[var(--signal)]">
                {erro}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAberto(false)} disabled={enviando} className="btn-link text-sm">
                Cancelar
              </button>
              <button type="button" onClick={colocar} disabled={enviando || !ate || motivo.trim().length < 3 || solicitadoPor.trim().length < 3} className="btn-primary px-4 py-1.5 text-sm">
                {enviando ? "Salvando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

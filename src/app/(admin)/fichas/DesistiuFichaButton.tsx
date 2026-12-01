"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { marcarFichaDesistiu } from "@/lib/actions";

// "Desistiu": abre uma janela para escrever o motivo (obrigatório). A ficha é apagada, para o núcleo mandar outra
// pessoa no lugar (o número fica livre), e a desistência fica registrada para o relatório aos núcleos.
export default function DesistiuFichaButton({ id, numero, nome, nucleo }: { id: number; numero: number; nome: string; nucleo: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function confirmar() {
    setErro("");
    setEnviando(true);
    const r = await marcarFichaDesistiu(id, motivo).catch(() => ({ erro: "Falha na conexão. Tente de novo." }));
    setEnviando(false);
    if (r.erro) return setErro(r.erro);
    setAberto(false);
    setMotivo("");
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="btn-link text-sm text-[var(--amber)]">
        Desistiu
      </button>
      {aberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 text-left"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !enviando) setAberto(false);
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby={`desistiu-${id}`} className="card w-full max-w-md p-5 space-y-4">
            <div>
              <p id={`desistiu-${id}`} className="font-medium text-[var(--ink)]">
                Desistência
              </p>
              <p className="text-sm text-[var(--ink-soft)]/80">
                Ficha {numero} — {nome} · {nucleo}
              </p>
            </div>
            <label className="block text-sm">
              Motivo da desistência
              <textarea
                autoFocus
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={500}
                rows={4}
                placeholder="Ex.: problema de saúde na família; vai fazer no próximo acampamento"
                className="input w-full mt-1"
              />
            </label>
            <p className="text-xs text-[var(--ink-soft)]/80">
              A ficha é <strong>apagada</strong> e o número <strong>{numero}</strong> fica livre para a pessoa que o núcleo
              mandar no lugar. O motivo fica guardado em <strong>Desistências</strong>, no fim desta página. Os arquivos da
              ficha preenchida vão para a lixeira do OneDrive.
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
              <button type="button" onClick={confirmar} disabled={enviando || motivo.trim().length < 3} className="btn-primary px-4 py-1.5 text-sm">
                {enviando ? "Salvando..." : "Confirmar desistência"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

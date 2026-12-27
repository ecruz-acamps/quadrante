import Link from "next/link";
import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { COR_TRIBO_HEX } from "@/lib/constants";
import { corDaTribo } from "@/lib/fichaArquivos";
import { MODELOS_ETIQUETA, emFolhas, lerModelo, lerPular, ordenarEtiquetas, porFolha } from "@/lib/etiquetasCamisetas";
import BotaoImprimir from "../../evangelizacao/imprimir/BotaoImprimir";

// Etiquetas para colar nas camisetas da missa de encerramento: nome, tamanho, tribo e nº da ficha, por tribo e em
// ordem alfabética, posicionadas nas medidas da folha adesiva escolhida (impressão a 100%, sem margens).
export default async function EtiquetasCamisetasPage({
  searchParams,
}: {
  searchParams: Promise<{ modelo?: string; tribo?: string; pular?: string }>;
}) {
  await requireUser();
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;
  const sp = await searchParams;
  const modelo = lerModelo(sp.modelo);
  const pular = lerPular(sp.pular, modelo);

  const [tribos, fichas] = await Promise.all([
    db.tribo.findMany({ where: { missaoId: missao.id }, orderBy: { nome: "asc" }, select: { id: true, nome: true, cor: true } }),
    db.neocampista.findMany({
      where: { missaoId: missao.id },
      select: { id: true, numero: true, nome: true, camiseta: true, triboId: true, tribo: { select: { nome: true } } },
    }),
  ]);
  const triboSel = sp.tribo === "sem" ? "sem" : tribos.find((t) => String(t.id) === sp.tribo) ? sp.tribo! : "";
  const filtradas = fichas.filter((f) => (triboSel === "" ? true : triboSel === "sem" ? f.triboId == null : String(f.triboId) === triboSel));
  const itens = ordenarEtiquetas(
    filtradas.map((f) => ({ ...f, tribo: f.tribo?.nome ?? null })),
    tribos.map((t) => t.nome),
  );
  const corDe = new Map(tribos.map((t) => [t.nome, t.cor || COR_TRIBO_HEX[t.nome] || "#9aa3b2"]));
  const folhas = emFolhas(itens, modelo, pular);
  const grande = modelo.altura >= 35;
  const semTamanho = itens.filter((i) => !i.camiseta).length;
  const mm = (v: number) => `${v}mm`;

  const exportar = `/camisetas-neocampistas/etiquetas/exportar${triboSel ? `?tribo=${triboSel}` : ""}`;

  return (
    <div>
      {/* na impressão só ficam as folhas: sem menu, sem margens e no tamanho exato do papel da etiqueta */}
      <style>{`@media print {
        @page { size: ${modelo.papel === "A4" ? "A4" : "letter"}; margin: 0; }
        aside, header, nav, .qd-sem-impressao { display: none !important; }
        html, body, main { background: #fff !important; }
        main { padding: 0 !important; overflow: visible !important; }
        .qd-folha { box-shadow: none !important; margin: 0 !important; }
        .qd-etiqueta { outline: none !important; }
      }`}</style>

      <div className="qd-sem-impressao print:hidden mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <h1 className="page-title">Etiquetas das camisetas</h1>
          <Link href="/camisetas-neocampistas" className="btn-link text-sm">
            ← Camisetas dos neocampistas
          </Link>
        </div>
        <p className="text-sm text-[var(--ink-soft)]/70 mb-4">
          Uma etiqueta por neocampista com nome, tamanho, tribo e nº da ficha, por tribo e em ordem alfabética, para colar
          nas camisetas da missa de encerramento.
        </p>

        <form className="card p-4 flex flex-wrap items-end gap-4 text-sm mb-4">
          <label className="flex flex-col gap-1">
            Folha de etiquetas
            <select name="modelo" defaultValue={modelo.id} className="input">
              {MODELOS_ETIQUETA.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Tribo
            <select name="tribo" defaultValue={triboSel} className="input">
              <option value="">Todas</option>
              {tribos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
              <option value="sem">Sem tribo</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Começar na etiqueta nº
            <input name="pular" type="number" min={1} max={porFolha(modelo)} defaultValue={pular + 1} className="input w-24" />
          </label>
          <button className="btn-primary px-4 py-2">Atualizar</button>
        </form>

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <BotaoImprimir />
          <a href={exportar} className="qd-btn qd-btn-ghost text-sm">
            Exportar planilha (.xlsx)
          </a>
          <span className="text-[var(--ink-soft)]/80">
            <strong>{itens.length}</strong> {itens.length === 1 ? "etiqueta" : "etiquetas"} em <strong>{folhas.length}</strong>{" "}
            {folhas.length === 1 ? "folha" : "folhas"}
          </span>
          {semTamanho > 0 && (
            <span className="text-[var(--signal)]">
              {semTamanho} sem tamanho na ficha (saem com “—”; complete em Fichas › Ver/Editar)
            </span>
          )}
        </div>
        <p className="mt-3 text-xs text-[var(--ink-soft)]/70">
          Na janela de impressão: papel <strong>{modelo.papel}</strong>, margens <strong>Nenhuma</strong> e escala{" "}
          <strong>100%</strong> (não “ajustar à página”). Imprima a primeira folha em papel comum e confira contra a luz,
          por cima da folha de etiquetas, antes de usar a adesiva.
        </p>
      </div>

      {itens.length === 0 ? (
        <p className="text-sm text-[var(--ink-soft)]/70">Nenhuma ficha para etiquetar.</p>
      ) : (
        <div className="overflow-x-auto">
          {folhas.map((folha, f) => (
            <div
              key={f}
              className="qd-folha relative bg-white shadow-md mx-auto mb-6 print:mb-0 overflow-hidden"
              style={{ width: mm(modelo.larguraPapel), height: mm(modelo.alturaPapel), breakAfter: f < folhas.length - 1 ? "page" : "auto" }}
            >
              {folha.map((e, i) => {
                const col = i % modelo.colunas;
                const lin = Math.floor(i / modelo.colunas);
                const cor = e?.tribo ? corDe.get(e.tribo) ?? "#9aa3b2" : "#9aa3b2";
                return (
                  <div
                    key={i}
                    className="qd-etiqueta absolute flex items-stretch overflow-hidden"
                    style={{
                      left: mm(modelo.margemEsquerda + col * modelo.passoH),
                      top: mm(modelo.margemTopo + lin * modelo.passoV),
                      width: mm(modelo.largura),
                      height: mm(modelo.altura),
                      outline: "1px dashed #d4d8e0",
                      outlineOffset: "-1px",
                    }}
                  >
                    {e && (
                      <>
                        <div style={{ width: "2.2mm", borderLeft: `2.2mm solid ${cor}` }} aria-hidden />
                        <div className="flex min-w-0 flex-1 flex-col justify-center" style={{ padding: grande ? "2mm 2.5mm" : "1mm 1.8mm", color: "#111" }}>
                          <div
                            className="font-bold leading-tight"
                            style={{ fontSize: grande ? "13pt" : "9pt", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                          >
                            {e.nome}
                          </div>
                          <div style={{ fontSize: grande ? "9pt" : "7pt", marginTop: grande ? "1.2mm" : "0.6mm", color: "#333" }}>
                            {e.tribo ? `Tribo ${corDaTribo(e.tribo)}` : "Sem tribo"} · nº {e.numero}
                          </div>
                        </div>
                        <div
                          className="flex shrink-0 flex-col items-center justify-center font-bold"
                          style={{ width: grande ? "19mm" : "14mm", margin: grande ? "3mm 3mm 3mm 0" : "2mm 1.5mm 2mm 0", border: "0.5mm solid #111", borderRadius: "1.5mm", color: "#111" }}
                        >
                          <span style={{ fontSize: grande ? "6.5pt" : "4.5pt", fontWeight: 500, letterSpacing: grande ? "0.04em" : "0" }}>CAMISETA</span>
                          <span style={{ fontSize: grande ? "22pt" : "14pt", lineHeight: 1 }}>{e.camiseta || "—"}</span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Liga o PDF da ficha online (pdfFichaOnline.ts) ao banco e ao OneDrive. Fora dos arquivos "use server".
import { db } from "./db";
import { oneDrive } from "./oneDrive";
import { enviarFichaPreenchida, lerPartes } from "./fichaArquivos";
import { lerDados } from "./fichaOnline";
import { numeroFicha } from "./fichaOnlineRegras";
import { gerarPdfFichaOnline } from "./pdfFichaOnline";

// nome da parte dentro do PDF único da ficha (o arquivo no OneDrive é renomeado para "NNN - Nome[ - COR].pdf")
export const nomeParteFichaOnline = (numero: number) => `Ficha online nº ${numeroFicha(numero)}.pdf`;

export async function pdfDaFichaOnline(id: number): Promise<{ pdf: Uint8Array; nome: string; numero: number } | null> {
  const f = await db.fichaOnline.findUnique({
    where: { id },
    include: { missao: { select: { nome: true } }, selfie: { select: { dados: true } } },
  });
  const dados = f ? lerDados(f.dados) : null;
  if (!f || !dados) return null;
  const pdf = await gerarPdfFichaOnline({
    numero: f.numero,
    missaoNome: f.missao.nome,
    nucleo: f.nucleo,
    dados,
    selfie: f.selfie?.dados ?? null,
    enviadaEm: f.enviadaEm,
    aceiteEm: f.aceiteEm,
    ipEnvio: f.ipEnvio,
    confirmadaEm: f.confirmadaEm,
    confirmadaPor: f.confirmadaPor,
  });
  return { pdf, nome: `${numeroFicha(f.numero)} - ${dados.nome}.pdf`, numero: f.numero };
}

export type SituacaoPdfOnline = "enviado" | "sem-onedrive" | "pendente";

// o PDF da ficha online já está no PDF único da ficha em Fichas?
export async function situacaoPdfOnline(neocampistaId: number, numero: number): Promise<SituacaoPdfOnline> {
  const arquivos = await db.fichaArquivo.findMany({ where: { neocampistaId }, select: { partes: true } });
  if (arquivos.some((a) => lerPartes(a.partes).some((p) => p.nome === nomeParteFichaOnline(numero)))) return "enviado";
  const od = await db.integracaoOneDrive.findUnique({ where: { id: 1 }, select: { id: true } });
  return od ? "pendente" : "sem-onedrive";
}

// Ficha online confirmada → PDF no OneDrive, no mesmo PDF único das fichas de papel (pasta da missão › Fichas,
// "NNN - Nome.pdf", com cópia na pasta da tribo depois do sorteio). Não duplica: se já foi, não faz nada.
export async function enviarPdfFichaOnline(fichaOnlineId: number): Promise<{ ok: true } | { ok: false; erro: string }> {
  const f = await db.fichaOnline.findUnique({ where: { id: fichaOnlineId }, select: { status: true, numero: true, neocampistaId: true } });
  if (!f || f.status !== "CONFIRMADA" || !f.neocampistaId) return { ok: false, erro: "A ficha online ainda não foi confirmada." };
  const situacao = await situacaoPdfOnline(f.neocampistaId, f.numero);
  if (situacao === "enviado") return { ok: true };
  if (situacao === "sem-onedrive") return { ok: false, erro: "O OneDrive não está conectado (Configurações)." };
  const gerado = await pdfDaFichaOnline(fichaOnlineId);
  if (!gerado) return { ok: false, erro: "Ficha sem dados." };
  try {
    const r = await enviarFichaPreenchida(f.neocampistaId, nomeParteFichaOnline(f.numero), Buffer.from(gerado.pdf), db, oneDrive(db));
    return r.ok ? { ok: true } : { ok: false, erro: r.erro };
  } catch (e) {
    const erro = `PDF da ficha online não foi para o OneDrive: ${(e as Error).message ?? "erro"}`.slice(0, 500);
    await db.neocampista.update({ where: { id: f.neocampistaId }, data: { arquivoErro: erro } }).catch(() => {});
    return { ok: false, erro };
  }
}

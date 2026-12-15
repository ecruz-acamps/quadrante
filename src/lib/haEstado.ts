// Situação da alta disponibilidade para a tela de Configurações. Quem escreve o arquivo é o `quadrante-ha tick`
// (scripts/ha/quadrante-ha), como root, a cada 30 s; o app só lê. Sem o arquivo: servidor único (nada a mostrar).
import { promises as fs } from "node:fs";

export const ARQUIVO_ESTADO_HA = process.env.HA_ESTADO_APP || "/var/lib/quadrante/ha-estado.json";

export type EstadoHa = {
  atualizadoEm: string;
  papel: string;
  papelOutro: string | null;
  esteNome: string;
  outroNome: string;
  versao: string;
  versaoOutro: string | null;
  sinalOutroSeg: number | null;
  // com a testemunha (terceiro voto, etcd): quantos votos este servidor alcança
  testemunha?: { votosNoAr: number; votosTotal: number } | null;
};

export type ResumoHa = {
  este: string;
  outro: string;
  versoes: string;
  testemunha: string | null;
  avisos: string[];
};

const curta = (v: string | null) => (v && v !== "?" ? v.slice(0, 7) : "?");

export function resumirEstadoHa(e: EstadoHa, agoraMs: number): ResumoHa {
  const avisos: string[] = [];
  const idadeArquivo = Math.round((agoraMs - Date.parse(e.atualizadoEm)) / 1000);
  if (!Number.isFinite(idadeArquivo) || idadeArquivo > 120) {
    avisos.push("O vigia da alta disponibilidade não atualiza esta informação há mais de 2 minutos (quadrante-ha-tick parado?).");
  }
  const sinal = e.sinalOutroSeg;
  if (e.papelOutro !== "reserva") {
    avisos.push(`${e.outroNome} não responde como reserva: a réplica do banco está parada. Confira a VPN.`);
  } else if (sinal === null || sinal > 300) {
    avisos.push(`Último sinal de ${e.outroNome} há mais de 5 minutos.`);
  }
  if (e.versaoOutro && e.versaoOutro !== e.versao) {
    avisos.push(`Versões diferentes: ${e.outroNome} ainda está na ${curta(e.versaoOutro)} (ele se atualiza sozinho em alguns minutos).`);
  }
  const t = e.testemunha;
  if (t && t.votosNoAr < t.votosTotal) {
    avisos.push(
      t.votosNoAr * 2 > t.votosTotal
        ? `Só ${t.votosNoAr} de ${t.votosTotal} votos no ar (a testemunha ou o outro servidor está fora): o sistema segue, mas sem folga para a troca automática.`
        : `Sem maioria (${t.votosNoAr} de ${t.votosTotal} votos): este servidor não alcança a testemunha nem o outro. Confira a rede.`,
    );
  }
  return {
    este: `${e.esteNome}: ${e.papel === "ativo" ? "ATIVO (este)" : e.papel}`,
    outro: `${e.outroNome}: ${e.papelOutro ?? "não alcançado"}${sinal !== null ? ` · último sinal há ${sinal} s` : ""}`,
    versoes: `Versão: ${curta(e.versao)} aqui · ${curta(e.versaoOutro)} em ${e.outroNome}`,
    testemunha: t ? `Troca automática pela testemunha: ${t.votosNoAr} de ${t.votosTotal} votos no ar` : null,
    avisos,
  };
}

export async function lerEstadoHa(arquivo = ARQUIVO_ESTADO_HA): Promise<EstadoHa | null> {
  try {
    const e = JSON.parse(await fs.readFile(arquivo, "utf8")) as EstadoHa;
    return e && typeof e.papel === "string" ? e : null;
  } catch {
    return null;
  }
}

// para a página: lê o arquivo e resume agora (null = servidor único)
export async function resumoHaAtual(): Promise<ResumoHa | null> {
  const e = await lerEstadoHa();
  return e ? resumirEstadoHa(e, Date.now()) : null;
}

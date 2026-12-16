// API do app dos núcleos (ecruz-acamps/fichas-online): regras puras, sem banco nem Next. Testado em nucleosApiRegras.test.ts.
// O app dos núcleos não guarda fichas: pede tudo aqui, por núcleo e missão, com a chave NUCLEOS_API_CHAVE
// (Configurações › App dos núcleos) e o nome de quem está fazendo, para a auditoria e os avisos no Discord.
import { ROTULO_STATUS_FICHA, type StatusFichaOnline } from "./fichaOnlineRegras";

// ---------- chave ----------
export const PREFIXO_CHAVE_NUCLEOS = "nqk_";
const BASE64URL = /^[A-Za-z0-9_-]+$/;
export const TAMANHO_CHAVE_NUCLEOS = 44; // nqk_ + 40

// `bytes` aleatórios (crypto.randomBytes(30)) → nqk_ + 40 caracteres base64url
export function montarChaveNucleos(bytes: Uint8Array): string {
  if (bytes.length < 30) throw new Error("A chave precisa de 30 bytes aleatórios.");
  return PREFIXO_CHAVE_NUCLEOS + Buffer.from(bytes.subarray(0, 30)).toString("base64url");
}
export const chaveNucleosValida = (c: string) =>
  c.length === TAMANHO_CHAVE_NUCLEOS && c.startsWith(PREFIXO_CHAVE_NUCLEOS) && BASE64URL.test(c.slice(PREFIXO_CHAVE_NUCLEOS.length));

export function chaveDoCabecalho(authorization: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(authorization ?? "");
  return m ? m[1] : null;
}

// ---------- quem fez ----------
// O app manda o nome e o e-mail da conta, codificados (encodeURIComponent), em X-Nucleos-Usuario e X-Nucleos-Conta.
export type Autor = { nome: string; conta: string | null };
const limpo = (v: string, max: number) => v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
function decodificar(v: string | null): string {
  if (!v) return "";
  try {
    return decodeURIComponent(v);
  } catch {
    return "";
  }
}
export function lerAutor(usuario: string | null, conta: string | null): Autor | null {
  const nome = limpo(decodificar(usuario), 80);
  if (nome.length < 2) return null;
  const email = limpo(decodificar(conta), 120);
  return { nome, conta: email || null };
}
// como fica gravado no Quadrante (desistiuPor, avisos): deixa claro que veio do app dos núcleos
export const autorNoQuadrante = (a: Autor) => `${a.nome} (app dos núcleos)`;

// ---------- caminho ----------
export type Rota =
  | { tipo: "status" }
  | { tipo: "missoes" }
  | { tipo: "fichas"; missaoId: number; nucleo: string }
  | { tipo: "cartoes"; missaoId: number; nucleo: string }
  | { tipo: "ficha" | "selfie" | "pdf" | "contraSenha" | "desistencia"; missaoId: number; nucleo: string; numero: number };

const SUB_FICHA: Record<string, "selfie" | "pdf" | "contraSenha" | "desistencia"> = {
  selfie: "selfie",
  pdf: "pdf",
  "contra-senha": "contraSenha",
  desistencia: "desistencia",
};
const ESCRITA = new Set(["contraSenha", "desistencia"]);
const inteiro = (v: string) => (/^\d{1,9}$/.test(v) ? Number(v) : NaN);

// partes já decodificadas pelo Next (params do [...caminho]); null = 404, "metodo" = 405
export function lerRota(metodo: string, partes: string[]): Rota | null | "metodo" {
  const [a, mId, b, nucleoBruto, c, num, sub, ...resto] = partes;
  let rota: Rota | null = null;
  if (partes.length === 1 && a === "status") rota = { tipo: "status" };
  else if (partes.length === 1 && a === "missoes") rota = { tipo: "missoes" };
  else if (a === "missoes" && b === "nucleos" && partes.length >= 5 && !resto.length) {
    const missaoId = inteiro(mId);
    const nucleo = (nucleoBruto ?? "").trim();
    if (!(missaoId > 0) || !nucleo) return null;
    if (partes.length === 5 && c === "fichas") rota = { tipo: "fichas", missaoId, nucleo };
    else if (partes.length === 5 && c === "cartoes") rota = { tipo: "cartoes", missaoId, nucleo };
    else if (c === "fichas" && (partes.length === 6 || partes.length === 7)) {
      const numero = inteiro(num);
      if (!(numero > 0)) return null;
      const tipo = partes.length === 6 ? "ficha" : SUB_FICHA[sub];
      if (tipo) rota = { tipo, missaoId, nucleo, numero };
    }
  }
  if (!rota) return null;
  const escrita = ESCRITA.has(rota.tipo);
  if ((metodo === "POST") !== escrita) return "metodo";
  return rota;
}

// ---------- situação da ficha, como o núcleo vê ----------
export const SITUACOES_NUCLEO = ["NAO_PREENCHIDA", "AGUARDANDO", "DEVOLVIDA", "CONFIRMADA", "USADA_NO_PAPEL", "DESISTIU"] as const;
export type SituacaoNucleo = (typeof SITUACOES_NUCLEO)[number];
export const ROTULO_SITUACAO_NUCLEO: Record<SituacaoNucleo, string> = {
  NAO_PREENCHIDA: ROTULO_STATUS_FICHA.DISPONIVEL,
  AGUARDANDO: ROTULO_STATUS_FICHA.ENVIADA,
  DEVOLVIDA: ROTULO_STATUS_FICHA.DEVOLVIDA,
  CONFIRMADA: ROTULO_STATUS_FICHA.CONFIRMADA,
  USADA_NO_PAPEL: "Usada no papel",
  DESISTIU: "Desistiu (nº liberado)",
};

// "desistiu": o número foi liberado por desistência e ninguém preencheu de novo (o cartão continua valendo)
export function situacaoNucleo(f: { status: string; usadaNoPapel: boolean; desistiu: boolean }): SituacaoNucleo {
  switch (f.status as StatusFichaOnline) {
    case "ENVIADA":
      return "AGUARDANDO";
    case "DEVOLVIDA":
      return "DEVOLVIDA";
    case "CONFIRMADA":
      return "CONFIRMADA";
    default:
      if (f.usadaNoPapel) return "USADA_NO_PAPEL";
      return f.desistiu ? "DESISTIU" : "NAO_PREENCHIDA";
  }
}

export type ResumoNucleo = {
  recebidas: number; // números (cartões) criados para o núcleo
  preenchidas: number; // aguardando + devolvidas + confirmadas
  aguardando: number;
  devolvidas: number;
  confirmadas: number;
  usadasNoPapel: number;
  desistencias: number; // desistências registradas do núcleo nesta missão
  faltam: number; // cartões que ainda ninguém preencheu (nem no papel)
};

export function resumoDoNucleo(situacoes: SituacaoNucleo[], desistencias: number): ResumoNucleo {
  const n = (s: SituacaoNucleo) => situacoes.filter((x) => x === s).length;
  const aguardando = n("AGUARDANDO");
  const devolvidas = n("DEVOLVIDA");
  const confirmadas = n("CONFIRMADA");
  return {
    recebidas: situacoes.length,
    preenchidas: aguardando + devolvidas + confirmadas,
    aguardando,
    devolvidas,
    confirmadas,
    usadasNoPapel: n("USADA_NO_PAPEL"),
    desistencias,
    faltam: n("NAO_PREENCHIDA") + n("DESISTIU"),
  };
}

// endereço público da ficha online: o do túnel, se houver; senão o desta requisição
export function linkPublicoFicha(slug: string, tunelHostname: string | undefined, host: string | null, proto: string | null): string {
  if (tunelHostname) return `https://${tunelHostname}/ficha/${slug}`;
  const h = host ?? "";
  const p = proto ?? (/^(localhost|127\.|192\.168\.|10\.)/.test(h) ? "http" : "https");
  return `${p}://${h}/ficha/${slug}`;
}

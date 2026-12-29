// KD: formulário de avaliação que os servos respondem depois da missão. Regras puras (sem banco).
// - quem é do setor LÍDERES responde o KD dos líderes; os demais, o KD dos servos;
// - o servo se identifica pelo nome e pelos 4 últimos dígitos do celular cadastrado no Quadrante daquela missão;
// - as respostas são lidas sem nome; só o SUPER identifica, com motivo registrado (o formulário avisa).
import { createHmac, timingSafeEqual } from "node:crypto";
import { chaveNome, digitos } from "./posEncontrosRegras";
import { ehSetorLideres } from "./setorLideres";
import type { RespostaSalva } from "./servirRespostas";

export type Publico = "SERVOS" | "LIDERES";
export const PUBLICOS: { valor: Publico; nome: string }[] = [
  { valor: "SERVOS", nome: "KD dos servos" },
  { valor: "LIDERES", nome: "KD dos líderes" },
];
export const publicoDoSetor = (setor: string): Publico => (ehSetorLideres(setor) ? "LIDERES" : "SERVOS");
export const lerPublico = (v: unknown): Publico => (v === "LIDERES" ? "LIDERES" : "SERVOS");

// setor com menos respostas que isso aparece como "setor com poucas respostas", para não entregar quem respondeu
export const MIN_RESPOSTAS_SETOR = 3;

export const AVISO_CONFIDENCIAL =
  "Suas respostas são confidenciais: a coordenação lê sem o seu nome. Só em caso de algo grave a coordenação geral pode identificar quem respondeu, para conversar com você.";

const PALAVRAS_FRACAS = new Set(["de", "da", "do", "das", "dos", "e"]);
const partes = (nome: string) => chaveNome(nome).split(" ").filter((p) => p && !PALAVRAS_FRACAS.has(p));

// nome digitado bate com o do cadastro: igual (sem acento e caixa) ou mesmo primeiro nome e todas as outras palavras
// digitadas presentes no cadastro (ex.: "Maria Souza" para "Maria Aparecida de Souza")
export function nomeConfere(digitado: string, cadastro: string): boolean {
  const a = partes(digitado), b = partes(cadastro);
  if (a.length < 2 || b.length === 0) return false;
  if (a.join(" ") === b.join(" ")) return true;
  return a[0] === b[0] && a.slice(1).every((p) => b.includes(p));
}

export type ServoKd = { id: number; nome: string; celular: string | null; setor: string };

export function acharServo<T extends ServoKd>(servos: T[], nome: string, finalCelular: string): T | null {
  const fim = digitos(finalCelular);
  if (fim.length !== 4) return null;
  const achados = servos.filter((s) => digitos(s.celular).endsWith(fim) && nomeConfere(nome, s.nome));
  return achados.length === 1 ? achados[0] : null;
}

// "passe" entregue ao servo depois de se identificar, para enviar as respostas sem digitar de novo
export function assinarPasse(missaoId: number, servoId: number, segredo: string, agoraMs = Date.now()): string {
  const exp = Math.floor(agoraMs / 1000) + 2 * 60 * 60;
  const corpo = `${missaoId}.${servoId}.${exp}`;
  return `${corpo}.${createHmac("sha256", segredo).update(`kd.${corpo}`).digest("hex")}`;
}

export function lerPasse(passe: string, missaoId: number, segredo: string, agoraMs = Date.now()): number | null {
  const [m, s, exp, ass] = String(passe ?? "").split(".");
  if (!m || !s || !exp || !ass || Number(m) !== missaoId) return null;
  if (Number(exp) < Math.floor(agoraMs / 1000)) return null;
  const esperado = createHmac("sha256", segredo).update(`kd.${m}.${s}.${exp}`).digest("hex");
  if (ass.length !== esperado.length || !timingSafeEqual(Buffer.from(ass), Buffer.from(esperado))) return null;
  return Number(s) || null;
}

// ---------- resultados ----------

type PerguntaRes = { id: number; titulo: string; tipo: string; opcoes: string[] };
export type ResumoPergunta =
  | { id: number; titulo: string; tipo: "CONTAGEM"; respostas: number; contagem: { opcao: string; qtd: number }[] }
  | { id: number; titulo: string; tipo: "NUMERO"; respostas: number; media: number | null; contagem: { opcao: string; qtd: number }[] }
  | { id: number; titulo: string; tipo: "TEXTO"; respostas: number; textos: { respostaId: number; setor: string; texto: string }[] };

export function setorVisivel(setor: string, qtdNoSetor: Map<string, number>): string {
  return (qtdNoSetor.get(setor) ?? 0) >= MIN_RESPOSTAS_SETOR ? setor : "setor com poucas respostas";
}

export function resumirKd(perguntas: PerguntaRes[], respostas: { id: number; setor: string; respostas: RespostaSalva[] }[]): ResumoPergunta[] {
  const qtdNoSetor = new Map<string, number>();
  for (const r of respostas) qtdNoSetor.set(r.setor, (qtdNoSetor.get(r.setor) ?? 0) + 1);
  return perguntas.map((p) => {
    const valores = respostas.flatMap((r) => {
      const v = r.respostas.find((x) => x.perguntaId === p.id)?.valor;
      return v == null || v === "" ? [] : [{ r, v }];
    });
    if (p.tipo === "TEXTO_CURTO" || p.tipo === "TEXTO_LONGO" || p.tipo === "DATA") {
      return { id: p.id, titulo: p.titulo, tipo: "TEXTO" as const, respostas: valores.length, textos: valores.map(({ r, v }) => ({ respostaId: r.id, setor: setorVisivel(r.setor, qtdNoSetor), texto: String(v) })) };
    }
    const conta = new Map<string, number>();
    for (const { v } of valores) for (const x of Array.isArray(v) ? v : [v]) conta.set(String(x), (conta.get(String(x)) ?? 0) + 1);
    const ordem = p.tipo === "SIM_NAO" ? ["Sim", "Não"] : p.opcoes;
    // as opções da pergunta aparecem todas (mesmo com zero, para a escala de notas ficar inteira); "Outra" e números no fim
    const extras = [...conta.keys()].filter((o) => !ordem.includes(o)).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
    const contagem = [...ordem, ...extras].map((opcao) => ({ opcao, qtd: conta.get(opcao) ?? 0 }));
    if (p.tipo === "NUMERO") {
      const nums = valores.map(({ v }) => Number(String(v).replace(",", "."))).filter((n) => Number.isFinite(n));
      return { id: p.id, titulo: p.titulo, tipo: "NUMERO" as const, respostas: valores.length, media: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null, contagem };
    }
    return { id: p.id, titulo: p.titulo, tipo: "CONTAGEM" as const, respostas: valores.length, contagem };
  });
}

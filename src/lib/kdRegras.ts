// Cadezão (avaliação individual do servo, antes "KD"): formulário que os servos respondem depois da missão.
// Regras puras (sem banco):
// - o mesmo formulário para todos os servos (líderes inclusive);
// - o servo se identifica pelo nome e pelos 4 últimos dígitos do celular cadastrado no Quadrante daquela missão;
// - as respostas são identificadas e vão para o sistema de Governança (só o Presidente, o Coordenador da
//   Associação e o superadmin de lá leem); o Quadrante guarda só quem respondeu.
import { createHmac, timingSafeEqual } from "node:crypto";
import { chaveNome, digitos } from "./posEncontrosRegras";
import type { RespostaSalva } from "./servirRespostas";

// as perguntas ficam todas no público SERVOS (a coluna veio do KD, que separava servos e líderes)
export const PUBLICO = "SERVOS";

export const TITULO_CADEZAO = "Cadezão – Avaliação individual do servo";
export const ORIENTACOES_CADEZAO = [
  "Esta avaliação tem como principal objetivo escutar cada servo, conhecer sua experiência, compreender as dificuldades encontradas e identificar oportunidades de crescimento pessoal, espiritual e comunitário.",
  "As respostas são confidenciais e somente terão acesso a elas:",
];
export const LEITORES_CADEZAO = [
  "O Presidente da Associação, que também exerce a função de Diretor Espiritual;",
  "O Coordenador da Associação dos Campistas.",
];
export const ORIENTACOES_FINAIS = [
  "Queremos que todos tenham a oportunidade de ser ouvidos. Por meio dessa escuta, desejamos cuidar cada vez melhor dos nossos servos, fortalecer a unidade e a fraternidade, aprimorar nossos serviços e crescer juntos na missão evangelizadora.",
  "Antes de responder, faça um breve momento de oração, invocando o Espírito Santo. Responda com liberdade, sinceridade, humildade e caridade.",
];
export const ENCERRAMENTO_CADEZAO = [
  "Sua experiência é importante para nós!",
  "Queremos construir uma obra em que cada servo se sinta acolhido, escutado, valorizado e corresponsável pela missão evangelizadora.",
  "Que São Padre Pio interceda por nossa caminhada de serviço e santidade!",
];

// título da pergunta "1. Preparação espiritual — Como você…": a parte antes do travessão vira o tema em destaque
export function partesDoTitulo(titulo: string): { tema: string | null; texto: string } {
  const i = titulo.indexOf(" — ");
  return i > 0 ? { tema: titulo.slice(0, i).trim(), texto: titulo.slice(i + 3).trim() } : { tema: null, texto: titulo };
}

// ---------- entrega ao sistema de Governança ----------

export type EnvioCadezao = {
  origemId: string;
  missao: string;
  setor: string;
  servoNome: string;
  servoCelular: string | null;
  respondidaEm: string;
  respostas: { pergunta: string; resposta: string }[];
};

export function montarEnvio(r: {
  servoId: number;
  missaoNome: string;
  setor: string;
  servoNome: string;
  servoCelular: string | null;
  criadaEm: Date;
  respostas: RespostaSalva[];
}): EnvioCadezao {
  return {
    // um por servo e missão (o servo é único na missão): reenviar não duplica lá
    origemId: `servo-${r.servoId}`,
    missao: r.missaoNome,
    setor: r.setor,
    servoNome: r.servoNome,
    servoCelular: r.servoCelular,
    respondidaEm: r.criadaEm.toISOString(),
    respostas: r.respostas.map((x) => ({ pergunta: x.titulo, resposta: Array.isArray(x.valor) ? x.valor.join(", ") : String(x.valor) })),
  };
}

export function mensagemErroEnvio(status: number, corpo: string): string {
  if (status === 401) return "A Governança recusou o token (confira o token do Cadezão nos dois sistemas).";
  if (status === 404) return "Endereço da Governança errado ou sem a API do Cadezão (atualize a Governança).";
  let detalhe = "";
  try {
    detalhe = String((JSON.parse(corpo) as { erro?: string }).erro ?? "");
  } catch {
    /* corpo não é JSON */
  }
  return `A Governança respondeu ${status}${detalhe ? `: ${detalhe.replace(/\.$/, "")}` : ""}.`;
}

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

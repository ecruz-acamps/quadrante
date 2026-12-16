// Ficha de inscrição online: preenchida e aprovada no app dos núcleos; aqui chegam as aprovadas (nucleosApi.ts).
// Puro (sem banco nem Next), testado em fichaOnlineRegras.test.ts.

export const STATUS_FICHA_ONLINE = ["DISPONIVEL", "ENVIADA", "DEVOLVIDA", "CONFIRMADA"] as const;
export type StatusFichaOnline = (typeof STATUS_FICHA_ONLINE)[number];
export const ROTULO_STATUS_FICHA: Record<StatusFichaOnline, string> = {
  DISPONIVEL: "Não preenchida",
  ENVIADA: "Com o núcleo (app)",
  DEVOLVIDA: "Com o núcleo (app)",
  CONFIRMADA: "Aprovada",
};

// ---------- números de ficha ----------
export const numeroFicha = (n: number) => String(n).padStart(3, "0");

// ---------- dados da ficha ----------
export type Responsavel = { nome: string; parentesco: string; endereco: string; bairro: string; referencia: string; telefone: string };
export type Medicacao = { jejum: string; manha: string; meioDia: string; noite: string };

export type DadosFichaOnline = {
  nome: string;
  redeSocial: string | null;
  cep?: string | null; // 8 dígitos (fichas enviadas antes do campo não têm)
  endereco: string;
  numeroEndereco: string;
  bairro: string;
  cidade: string;
  telefoneFixo: string | null;
  celular: string;
  email: string | null;
  nascimento: string; // AAAA-MM-DD
  altura: number | null; // metros
  peso: number | null; // kg
  sexo: "MASCULINO" | "FEMININO";
  batizado: boolean;
  primeiraComunhao: boolean;
  crismado: boolean;
  casouNaIgreja: boolean;
  segundaUniao: boolean;
  pastoral: string | null;
  tomaRemedio: boolean;
  medicacao: Medicacao | null;
  alergiaMedicacao: string | null;
  restricaoMedica: string | null;
  vicio: string | null;
  parenteAmigo: string | null;
  quemConvidou: string | null;
  motivo: string;
  camiseta: string;
  rg: string | null;
  cpf: string; // só dígitos
  responsaveis: Responsavel[];
  aceiteSaude: true;
  aceiteLgpd: true;
  aceiteImagem: true;
  assinatura: string; // nome completo digitado como assinatura
  termosVersao?: number; // versão dos termos aceitos (ver TERMOS_VERSAO); fichas antigas não têm = versão 1
};

// 1: termos originais. 2: o termo de LGPD diz que o núcleo que entregou a ficha vê os dados e a selfie (app dos núcleos).
// Mudou o texto de um termo no formulário? Suba a versão e guarde o texto antigo em pdfFichaOnline.ts.
export const TERMOS_VERSAO = 2;

export function idadeEm(nascimento: string, hoje: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento);
  if (!m) return null;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(Date.UTC(a, mes - 1, d));
  if (data.getUTCFullYear() !== a || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== d) return null;
  let idade = hoje.getUTCFullYear() - a;
  if (hoje.getUTCMonth() + 1 < mes || (hoje.getUTCMonth() + 1 === mes && hoje.getUTCDate() < d)) idade--;
  return idade;
}

export function dadosParaNeocampista(d: DadosFichaOnline, hoje = new Date()) {
  return {
    nome: d.nome,
    endereco: `${d.endereco}, ${d.numeroEndereco}`,
    bairro: d.bairro,
    cidade: d.cidade,
    celular: d.celular,
    cpf: d.cpf,
    idade: idadeEm(d.nascimento, hoje),
    altura: d.altura,
    peso: d.peso,
    sexo: d.sexo,
    camiseta: d.camiseta,
  };
}

// ---------- conferência do CPF nas pré-fichas ----------
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
export type ConferenciaPrefichas =
  | { situacao: "ENCONTRADA"; nome: string | null; status: string; modalidade: string; mesmaModalidade: boolean | null }
  | { situacao: "NAO_ENCONTRADA" }
  | { situacao: "NAO_CONFERIDA"; motivo: string };

export function textoConferencia(c: ConferenciaPrefichas | null, nomeFicha: string): { tom: "ok" | "alerta"; texto: string } {
  if (!c) return { tom: "alerta", texto: "CPF ainda não conferido nas pré-fichas." };
  if (c.situacao === "NAO_CONFERIDA") return { tom: "alerta", texto: `CPF não conferido nas pré-fichas: ${c.motivo}` };
  if (c.situacao === "NAO_ENCONTRADA") return { tom: "alerta", texto: "CPF sem pré-ficha: não encontramos este CPF no sistema de pré-fichas." };
  const partes = [`CPF com pré-ficha (${c.modalidade}, ${c.status.replace("_", " ")})`];
  let tom: "ok" | "alerta" = "ok";
  if (c.mesmaModalidade === false) {
    partes.push("de outra modalidade");
    tom = "alerta";
  }
  if (c.nome && semAcento(c.nome) !== semAcento(nomeFicha)) {
    partes.push(`em nome de ${c.nome}`);
    tom = "alerta";
  }
  return { tom, texto: partes.join(", ") + "." };
}

// ---------- ficha de papel x ficha online ----------
// Quem não consegue preencher pela internet (ex.: pessoa idosa) faz a ficha de papel, cadastrada à mão em Fichas.
// O número de papel não pode ser de uma ficha online já preenchida (enviada, devolvida ou confirmada): seria outra
// pessoa com o mesmo nº. Número de ficha online ainda não preenchida pode: a de papel fica com ele e a contra-senha
// daquele número deixa de abrir a ficha na internet.
export function erroNumeroPapel(numero: number, online: { status: string; nome: string | null } | null): string | null {
  if (!online || online.status === "DISPONIVEL") return null;
  const quem = online.nome ? ` de ${online.nome}` : "";
  const situacao = online.status === "CONFIRMADA" ? "aprovada" : "preenchida, com o núcleo";
  return `O nº ${numeroFicha(numero)} já é a ficha online${quem} (${situacao}). Use outro número para a ficha de papel.`;
}

// Número liberado (o campista desistiu ou a ficha foi excluída): a ficha online volta a "não preenchida" com a MESMA
// contra-senha (o cartão impresso continua valendo para quem o núcleo mandar no lugar) e sem nada da pessoa anterior.
export const FICHA_ONLINE_LIBERADA = {
  status: "DISPONIVEL",
  nome: null, cpf: null, celular: null, dados: null, enviadaEm: null, ipEnvio: null, aceiteEm: null, prefichas: null,
  motivoDevolucao: null, confirmadaEm: null, confirmadaPor: null, neocampistaId: null,
} as const;

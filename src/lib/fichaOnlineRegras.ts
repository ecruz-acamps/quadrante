// Ficha de inscrição online (no lugar da ficha de papel, assets/ficha-modelo.pdf).
// Puro (sem banco nem Next), testado em fichaOnlineRegras.test.ts.
import { cpfValido, soDigitos } from "./cpf";
import { normalizarNome } from "./nomes";
import { CAMISETAS } from "./constants";

export const STATUS_FICHA_ONLINE = ["DISPONIVEL", "ENVIADA", "DEVOLVIDA", "CONFIRMADA"] as const;
export type StatusFichaOnline = (typeof STATUS_FICHA_ONLINE)[number];
export const ROTULO_STATUS_FICHA: Record<StatusFichaOnline, string> = {
  DISPONIVEL: "Não preenchida",
  ENVIADA: "Aguardando conferência",
  DEVOLVIDA: "Devolvida para correção",
  CONFIRMADA: "Confirmada",
};
// o neocampista só edita enquanto a secretaria não confirmou
export const podeEditar = (status: string) => status === "DISPONIVEL" || status === "ENVIADA" || status === "DEVOLVIDA";

// ---------- contra-senha ----------
// 8 caracteres sem os que confundem (0/O, 1/I/L), mostrados como "ABCD-EF23"
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const TAMANHO_CONTRA_SENHA = 8;

// `aleatorio(n)` devolve um inteiro em [0, n): use crypto.randomInt no servidor
export function gerarContraSenha(aleatorio: (n: number) => number): string {
  let s = "";
  for (let i = 0; i < TAMANHO_CONTRA_SENHA; i++) s += ALFABETO[aleatorio(ALFABETO.length)];
  return s;
}
export const normalizarContraSenha = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const formatarContraSenha = (v: string) => `${v.slice(0, 4)}-${v.slice(4)}`;

// ---------- números de ficha ----------
export const MAX_FICHAS_POR_VEZ = 300;
export function intervaloValido(de: number, ate: number): string | null {
  if (!Number.isInteger(de) || !Number.isInteger(ate) || de < 1 || ate < de) return "Informe o intervalo de números (ex.: de 1 até 40).";
  if (ate - de + 1 > MAX_FICHAS_POR_VEZ) return `No máximo ${MAX_FICHAS_POR_VEZ} fichas por vez.`;
  if (ate > 9999) return "Número de ficha muito alto.";
  return null;
}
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

export const MAX_RESPONSAVEIS = 4;
const LIMITE_TEXTO = 300;
const LIMITE_LONGO = 2000;

type Ler = (campo: string) => string;
const limpo = (v: string, max = LIMITE_TEXTO) => v.replace(/\s+/g, " ").trim().slice(0, max);
const opcional = (v: string, max = LIMITE_TEXTO) => limpo(v, max) || null;
const marcado = (v: string) => v === "on" || v === "true" || v === "Sim";
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const telefoneValido = (d: string) => d.length >= 10 && d.length <= 11;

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

// número com vírgula ou ponto; altura aceita "1,75" ou "175" (cm)
function numero(v: string): number | null {
  const t = v.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export function validarFichaOnline(
  ler: Ler,
  hoje = new Date(),
): { ok: true; dados: DadosFichaOnline } | { ok: false; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  const obrig = (campo: string, msg: string, max = LIMITE_TEXTO) => {
    const v = limpo(ler(campo), max);
    if (!v) erros[campo] = msg;
    return v;
  };

  const nome = normalizarNome(limpo(ler("nome"), 150));
  if (nome.split(" ").filter(Boolean).length < 2) erros.nome = "Escreva o nome completo.";
  const temRede = ler("temRedeSocial") === "Sim";
  const redeSocial = temRede ? opcional(ler("redeSocial"), 150) : null;
  if (temRede && !redeSocial) erros.redeSocial = "Informe o nome do perfil.";
  const cepDigitos = soDigitos(ler("cep"));
  if (cepDigitos && cepDigitos.length !== 8) erros.cep = "O CEP tem 8 números.";
  const cep = cepDigitos.length === 8 ? cepDigitos : null;
  const endereco = obrig("endereco", "Informe a rua.");
  const numeroEndereco = obrig("numeroEndereco", "Informe o número (ou S/N).", 20);
  const bairro = obrig("bairro", "Informe o bairro.");
  const cidade = obrig("cidade", "Informe a cidade.");
  const fixo = soDigitos(ler("telefoneFixo"));
  if (fixo && !telefoneValido(fixo)) erros.telefoneFixo = "Telefone com DDD.";
  const celular = soDigitos(ler("celular"));
  if (!telefoneValido(celular)) erros.celular = "Informe o celular com DDD.";
  const email = opcional(ler("email"), 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erros.email = "E-mail inválido.";

  const nascimento = ler("nascimento").trim();
  const idade = idadeEm(nascimento, hoje);
  if (idade === null || idade < 5 || idade > 110) erros.nascimento = "Informe a data de nascimento.";
  let altura = numero(ler("altura"));
  if (altura !== null && altura > 3) altura = altura / 100; // digitou em centímetros
  if (altura !== null && !(altura >= 0.5 && altura <= 2.5)) erros.altura = "Altura em metros (ex.: 1,70).";
  const peso = numero(ler("peso"));
  if (peso !== null && !(peso >= 15 && peso <= 300)) erros.peso = "Peso em kg (ex.: 72).";
  const sexo = ler("sexo");
  if (sexo !== "MASCULINO" && sexo !== "FEMININO") erros.sexo = "Escolha o sexo.";

  const tomaRemedio = ler("tomaRemedio") === "Sim";
  if (!["Sim", "Não"].includes(ler("tomaRemedio"))) erros.tomaRemedio = "Responda se toma remédio.";
  const medicacao: Medicacao | null = tomaRemedio
    ? {
        jejum: limpo(ler("medJejum"), 500),
        manha: limpo(ler("medManha"), 500),
        meioDia: limpo(ler("medMeioDia"), 500),
        noite: limpo(ler("medNoite"), 500),
      }
    : null;
  if (medicacao && !Object.values(medicacao).some(Boolean)) erros.medicacao = "Escreva os remédios e a quantidade em cada horário.";
  const temAlergia = ler("temAlergia") === "Sim";
  const alergiaMedicacao = temAlergia ? opcional(ler("alergiaMedicacao")) : null;
  if (temAlergia && !alergiaMedicacao) erros.alergiaMedicacao = "Qual medicação causa alergia?";

  const camiseta = ler("camiseta");
  if (!CAMISETAS.includes(camiseta)) erros.camiseta = "Escolha o tamanho da camiseta.";
  const motivo = obrig("motivo", "Conte o que o levou a querer participar.", LIMITE_LONGO);

  const cpf = soDigitos(ler("cpf"));
  if (!cpfValido(cpf)) erros.cpf = "CPF inválido.";

  const responsaveis: Responsavel[] = [];
  for (let i = 1; i <= MAX_RESPONSAVEIS; i++) {
    const r: Responsavel = {
      nome: normalizarNome(limpo(ler(`resp${i}Nome`), 150)),
      parentesco: limpo(ler(`resp${i}Parentesco`), 60),
      endereco: limpo(ler(`resp${i}Endereco`)),
      bairro: limpo(ler(`resp${i}Bairro`), 100),
      referencia: limpo(ler(`resp${i}Referencia`)),
      telefone: soDigitos(ler(`resp${i}Telefone`)),
    };
    const algum = r.nome || r.parentesco || r.endereco || r.bairro || r.referencia || r.telefone;
    if (!algum) continue;
    if (!r.nome) erros[`resp${i}Nome`] = "Nome do responsável.";
    if (!r.parentesco) erros[`resp${i}Parentesco`] = "Parentesco.";
    if (!telefoneValido(r.telefone)) erros[`resp${i}Telefone`] = "Telefone com DDD.";
    responsaveis.push(r);
  }
  if (!responsaveis.length) erros.resp1Nome = "Informe pelo menos uma pessoa responsável para contato.";

  for (const t of ["aceiteSaude", "aceiteLgpd", "aceiteImagem"]) if (!marcado(ler(t))) erros[t] = "É preciso concordar para enviar a ficha.";
  const assinatura = limpo(ler("assinatura"), 150);
  if (!assinatura) erros.assinatura = "Digite seu nome completo para assinar.";
  else if (semAcento(assinatura) !== semAcento(nome)) erros.assinatura = "A assinatura precisa ser o mesmo nome completo da ficha.";

  if (Object.keys(erros).length) return { ok: false, erros };
  return {
    ok: true,
    dados: {
      nome, redeSocial, cep, endereco, numeroEndereco, bairro, cidade,
      telefoneFixo: fixo || null, celular, email, nascimento,
      altura: altura === null ? null : Math.round(altura * 100) / 100, peso,
      sexo: sexo as DadosFichaOnline["sexo"],
      batizado: marcado(ler("batizado")), primeiraComunhao: marcado(ler("primeiraComunhao")), crismado: marcado(ler("crismado")),
      casouNaIgreja: marcado(ler("casouNaIgreja")), segundaUniao: marcado(ler("segundaUniao")),
      pastoral: opcional(ler("pastoral"), 500),
      tomaRemedio, medicacao, alergiaMedicacao,
      restricaoMedica: opcional(ler("restricaoMedica"), 500),
      vicio: opcional(ler("vicio")),
      parenteAmigo: opcional(ler("parenteAmigo"), 500),
      quemConvidou: opcional(ler("quemConvidou")),
      motivo, camiseta, rg: opcional(ler("rg"), 30), cpf, responsaveis,
      aceiteSaude: true, aceiteLgpd: true, aceiteImagem: true, assinatura, termosVersao: TERMOS_VERSAO,
    },
  };
}

// o que vai para Fichas (Neocampistas) quando a secretaria confirma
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

// ---------- mensagem do WhatsApp na confirmação ----------
const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

export function mensagemConfirmacao(nome: string, missaoNome: string): string {
  return [
    `Paz e bem, ${primeiroNome(nome)}! 🙏`,
    "",
    "Aqui é do *Acampamento São Padre Pio*.",
    `Com muita alegria, confirmamos a sua inscrição no *${missaoNome}*! Sua ficha foi recebida e conferida.`,
    "",
    "“Aquele que começou em você a boa obra há de levá-la à perfeição” (Fl 1,6). Desde já estamos rezando por você e preparando tudo com muito carinho para este encontro com Deus.",
    "",
    "Como dizia São Padre Pio: *“Reze, espere e não se preocupe.”*",
    "",
    "Que Deus o abençoe. Até breve!",
  ].join("\n");
}

export function mensagemDevolucao(nome: string, missaoNome: string, motivo: string, link: string): string {
  return [
    `Paz e bem, ${primeiroNome(nome)}! 🙏`,
    "",
    `Aqui é do *Acampamento São Padre Pio*. Recebemos a sua ficha do *${missaoNome}*, mas precisamos de um ajuste:`,
    "",
    motivo,
    "",
    `Por favor, entre de novo em ${link} com o número da ficha e a contra-senha, corrija e envie. Obrigado!`,
  ].join("\n");
}

// ---------- ficha de papel x ficha online ----------
// Quem não consegue preencher pela internet (ex.: pessoa idosa) faz a ficha de papel, cadastrada à mão em Fichas.
// O número de papel não pode ser de uma ficha online já preenchida (enviada, devolvida ou confirmada): seria outra
// pessoa com o mesmo nº. Número de ficha online ainda não preenchida pode: a de papel fica com ele e a contra-senha
// daquele número deixa de abrir a ficha na internet.
export function erroNumeroPapel(numero: number, online: { status: string; nome: string | null } | null): string | null {
  if (!online || online.status === "DISPONIVEL") return null;
  const quem = online.nome ? ` de ${online.nome}` : "";
  const situacao = ROTULO_STATUS_FICHA[online.status as StatusFichaOnline]?.toLowerCase() ?? online.status;
  return `O nº ${numeroFicha(numero)} já é a ficha online${quem} (${situacao}). Use outro número para a ficha de papel.`;
}

// Número liberado (o campista desistiu ou a ficha foi excluída): a ficha online volta a "não preenchida" com a MESMA
// contra-senha (o cartão impresso continua valendo para quem o núcleo mandar no lugar) e sem nada da pessoa anterior.
export const FICHA_ONLINE_LIBERADA = {
  status: "DISPONIVEL",
  nome: null, cpf: null, celular: null, dados: null, enviadaEm: null, ipEnvio: null, aceiteEm: null, prefichas: null,
  motivoDevolucao: null, confirmadaEm: null, confirmadaPor: null, neocampistaId: null,
} as const;

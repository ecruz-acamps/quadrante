// API do app dos núcleos (ecruz-acamps/fichas-online): regras puras, sem banco nem Next. Testado em nucleosApiRegras.test.ts.
// A ficha online mora no app: lá se criam os números de cada núcleo e as contra-senhas, a pessoa preenche e o núcleo
// aprova. O Quadrante só recebe, com a chave NUCLEOS_API_CHAVE (Configurações › App dos núcleos):
// - os números de cada núcleo e se já foram preenchidos (sem contra-senha nem dados), para o Controle por núcleo e para
//   nenhuma ficha de papel usar um número já entregue;
// - a ficha aprovada pelo núcleo, que vira neocampista com o mesmo número.
// Na resposta dos números vão os que o Quadrante liberou depois da aprovação (desistência ou ficha excluída em Fichas)
// e os usados em ficha de papel, para o app liberar ou bloquear o número lá.
import { cpfValido } from "./cpf";
import type { DadosFichaOnline } from "./fichaOnlineRegras";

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
  | { tipo: "numeros"; missaoId: number }
  | { tipo: "ficha"; missaoId: number; numero: number }
  | { tipo: "migracao"; missaoId: number }
  | { tipo: "selfieMigracao"; missaoId: number; numero: number }
  | { tipo: "pagamento"; missaoId: number; numero: number };

const inteiro = (v: string | undefined) => (/^\d{1,9}$/.test(v ?? "") ? Number(v) : NaN);

// partes já decodificadas pelo Next (params do [...caminho]); null = 404, "metodo" = 405
// GET status · GET missoes · POST missoes/<id>/numeros · POST missoes/<id>/fichas/<nº>
// migração das fichas online criadas aqui para o app: POST missoes/<id>/migracao · GET missoes/<id>/migracao/selfies/<nº>
export function lerRota(metodo: string, partes: string[]): Rota | null | "metodo" {
  const [a, mId, b, num, c] = partes;
  let rota: Rota | null = null;
  if (partes.length === 1 && a === "status") rota = { tipo: "status" };
  else if (partes.length === 1 && a === "missoes") rota = { tipo: "missoes" };
  else if (a === "missoes" && inteiro(mId) > 0) {
    const missaoId = inteiro(mId);
    if (partes.length === 3 && b === "numeros") rota = { tipo: "numeros", missaoId };
    else if (partes.length === 4 && b === "fichas" && inteiro(num) > 0) rota = { tipo: "ficha", missaoId, numero: inteiro(num) };
    else if (partes.length === 5 && b === "fichas" && inteiro(num) > 0 && c === "pagamento") rota = { tipo: "pagamento", missaoId, numero: inteiro(num) };
    else if (partes.length === 3 && b === "migracao") rota = { tipo: "migracao", missaoId };
    else if (partes.length === 5 && b === "migracao" && num === "selfies" && inteiro(c) > 0) rota = { tipo: "selfieMigracao", missaoId, numero: inteiro(c) };
  }
  if (!rota) return null;
  const escrita = rota.tipo === "numeros" || rota.tipo === "ficha" || rota.tipo === "migracao" || rota.tipo === "pagamento";
  if ((metodo === "POST") !== escrita) return "metodo";
  return rota;
}

// ---------- números de cada núcleo ----------
// PREENCHIDA: enviada ou devolvida, ainda não aprovada (ou aprovada e ainda não recebida aqui);
// APROVADA: aprovada pelo núcleo e já recebida aqui (o app só diz APROVADA depois do envio dar certo)
export const SITUACOES_APP = ["DISPONIVEL", "PREENCHIDA", "APROVADA"] as const;
export type SituacaoApp = (typeof SITUACOES_APP)[number];
export type NumeroApp = { numero: number; nucleo: string; situacao: SituacaoApp };
export const MAX_NUMEROS = 5000;

// migrada: o app já trouxe as fichas online criadas aqui (POST migracao); libera apagar as contra-senhas e os dados delas
export function lerNumeros(corpo: unknown, nucleos: readonly string[]): { numeros: NumeroApp[]; migrada: boolean } | { erro: string } {
  const lista = (corpo as { numeros?: unknown } | null)?.numeros;
  if (!Array.isArray(lista)) return { erro: "Falta a lista de números." };
  if (lista.length > MAX_NUMEROS) return { erro: `No máximo ${MAX_NUMEROS} números por missão.` };
  const vistos = new Set<number>();
  const numeros: NumeroApp[] = [];
  for (const item of lista) {
    const { numero, nucleo, situacao } = (item ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(numero) || (numero as number) < 1 || (numero as number) > 99999) return { erro: "Número de ficha inválido." };
    if (vistos.has(numero as number)) return { erro: `O nº ${numero} veio repetido.` };
    if (typeof nucleo !== "string" || !nucleos.includes(nucleo)) return { erro: `Núcleo fora da lista do Quadrante no nº ${numero}.` };
    if (!SITUACOES_APP.includes(situacao as SituacaoApp)) return { erro: `Situação inválida no nº ${numero}.` };
    vistos.add(numero as number);
    numeros.push({ numero: numero as number, nucleo, situacao: situacao as SituacaoApp });
  }
  return { numeros, migrada: (corpo as { migrada?: unknown }).migrada === true };
}

export type LinhaOnline = { id: number; numero: number; nucleo: string | null; status: string };
export type PlanoNumeros = {
  criar: { numero: number; nucleo: string; status: "DISPONIVEL" | "ENVIADA" }[];
  atualizar: { id: number; nucleo: string; status: "DISPONIVEL" | "ENVIADA" }[];
  apagar: number[]; // ids
  liberadas: number[]; // aprovadas no app que aqui não estão mais confirmadas (desistência ou ficha excluída em Fichas)
};

// O que muda nas linhas de FichaOnline da missão para espelhar o app. Uma ficha CONFIRMADA (recebida do app) nunca é
// mexida por aqui: ela só sai por desistência ou exclusão em Fichas, e aí o número aparece em "liberadas".
export function planoNumeros(atuais: LinhaOnline[], vindos: NumeroApp[]): PlanoNumeros {
  const plano: PlanoNumeros = { criar: [], atualizar: [], apagar: [], liberadas: [] };
  const porNumero = new Map(atuais.map((l) => [l.numero, l]));
  const vindosPorNumero = new Map(vindos.map((v) => [v.numero, v]));
  for (const l of atuais) {
    if (l.status !== "CONFIRMADA" && !vindosPorNumero.has(l.numero)) plano.apagar.push(l.id);
  }
  for (const v of vindos) {
    const l = porNumero.get(v.numero);
    if (l?.status === "CONFIRMADA") continue;
    if (v.situacao === "APROVADA") plano.liberadas.push(v.numero);
    const status = v.situacao === "PREENCHIDA" ? "ENVIADA" : "DISPONIVEL";
    if (!l) plano.criar.push({ numero: v.numero, nucleo: v.nucleo, status });
    else if (l.status !== status || l.nucleo !== v.nucleo) plano.atualizar.push({ id: l.id, nucleo: v.nucleo, status });
  }
  return plano;
}

// ---------- ficha aprovada ----------
export const MAX_SELFIE_BYTES = 300 * 1024;
export type FichaRecebida = {
  nucleo: string;
  dados: DadosFichaOnline;
  selfie: Uint8Array<ArrayBuffer>;
  enviadaEm: Date;
  aceiteEm: Date;
  aprovadaEm: Date;
  ipEnvio: string | null;
};

const texto = (v: unknown, min: number, max: number) => typeof v === "string" && v.trim().length >= min && v.length <= max;
const textoOuNulo = (v: unknown, max: number) => v === null || v === undefined || (typeof v === "string" && v.length <= max);
const numeroOuNulo = (v: unknown) => v === null || v === undefined || (typeof v === "number" && Number.isFinite(v));
function data(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

// os dados vêm do mesmo validador da ficha (no app); aqui só confere o formato do que o Quadrante usa
export function conferirDados(d: unknown): DadosFichaOnline | string {
  if (!d || typeof d !== "object" || Array.isArray(d)) return "Ficha sem dados.";
  const x = d as Record<string, unknown>;
  if (!texto(x.nome, 2, 300)) return "Nome inválido.";
  if (typeof x.cpf !== "string" || !/^\d{11}$/.test(x.cpf) || !cpfValido(x.cpf)) return "CPF inválido.";
  for (const k of ["endereco", "numeroEndereco", "bairro", "cidade", "celular", "motivo", "camiseta", "assinatura"]) {
    if (!texto(x[k], 1, 2000)) return `Campo "${k}" inválido.`;
  }
  if (typeof x.nascimento !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.nascimento)) return "Data de nascimento inválida.";
  if (x.sexo !== "MASCULINO" && x.sexo !== "FEMININO") return "Sexo inválido.";
  for (const k of ["batizado", "primeiraComunhao", "crismado", "casouNaIgreja", "segundaUniao", "tomaRemedio"]) {
    if (typeof x[k] !== "boolean") return `Campo "${k}" inválido.`;
  }
  if (x.aceiteSaude !== true || x.aceiteLgpd !== true || x.aceiteImagem !== true) return "Faltam os aceites dos termos.";
  if (!numeroOuNulo(x.altura) || !numeroOuNulo(x.peso)) return "Altura ou peso inválido.";
  for (const k of ["redeSocial", "telefoneFixo", "email", "pastoral", "alergiaMedicacao", "restricaoMedica", "vicio", "parenteAmigo", "quemConvidou", "rg", "cep"]) {
    if (!textoOuNulo(x[k], 2000)) return `Campo "${k}" inválido.`;
  }
  if (!Array.isArray(x.responsaveis) || x.responsaveis.length > 10) return "Responsáveis inválidos.";
  return d as DadosFichaOnline;
}

export function lerFichaRecebida(corpo: unknown, nucleos: readonly string[]): FichaRecebida | { erro: string } {
  if (!corpo || typeof corpo !== "object") return { erro: "Corpo do pedido inválido." };
  const c = corpo as Record<string, unknown>;
  if (typeof c.nucleo !== "string" || !nucleos.includes(c.nucleo)) return { erro: "Núcleo fora da lista do Quadrante." };
  const dados = conferirDados(c.dados);
  if (typeof dados === "string") return { erro: dados };
  if (typeof c.selfie !== "string" || c.selfie.length > Math.ceil((MAX_SELFIE_BYTES * 4) / 3) + 8) return { erro: "Selfie ausente ou grande demais." };
  const selfie = new Uint8Array(Buffer.from(c.selfie, "base64"));
  if (selfie.length < 4 || selfie[0] !== 0xff || selfie[1] !== 0xd8) return { erro: "A selfie precisa ser JPEG." };
  const enviadaEm = data(c.enviadaEm);
  const aceiteEm = data(c.aceiteEm);
  const aprovadaEm = data(c.aprovadaEm);
  if (!enviadaEm || !aceiteEm || !aprovadaEm) return { erro: "Datas da ficha inválidas." };
  const ipEnvio = typeof c.ipEnvio === "string" ? c.ipEnvio.slice(0, 64) : null;
  return { nucleo: c.nucleo, dados, selfie, enviadaEm, aceiteEm, aprovadaEm, ipEnvio };
}

// ---------- pagamento da ficha (comprovante recebido pelo WhatsApp do app e "pagamento conferido" pelo núcleo) ----------
// O app manda o estado inteiro quando ele muda: o comprovante mais recente (ou nenhum) e se o núcleo conferiu.
export const TAMANHO_MAXIMO_COMPROVANTE_APP = 8 * 1024 * 1024;
const TIPOS_COMPROVANTE: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "application/pdf": ".pdf" };
export type PagamentoApp = {
  comprovante: { id: number; extensao: string; arquivo: Buffer } | null;
  conferido: { em: Date; por: string } | null;
};
export function lerPagamento(corpo: unknown): PagamentoApp | { erro: string } {
  const c = (corpo ?? {}) as { comprovante?: unknown; conferido?: unknown };
  let comprovante: PagamentoApp["comprovante"] = null;
  if (c.comprovante !== null && c.comprovante !== undefined) {
    const { id, tipo, arquivo } = c.comprovante as Record<string, unknown>;
    if (!Number.isInteger(id) || (id as number) < 1) return { erro: "Comprovante sem id." };
    const extensao = TIPOS_COMPROVANTE[String(tipo)];
    if (!extensao) return { erro: "Tipo de comprovante não aceito (foto ou PDF)." };
    if (typeof arquivo !== "string" || !arquivo) return { erro: "Comprovante sem o arquivo." };
    const buf = Buffer.from(arquivo, "base64");
    if (!buf.length || buf.length > TAMANHO_MAXIMO_COMPROVANTE_APP) return { erro: "Arquivo do comprovante vazio ou grande demais." };
    comprovante = { id: id as number, extensao, arquivo: buf };
  }
  let conferido: PagamentoApp["conferido"] = null;
  if (c.conferido !== null && c.conferido !== undefined) {
    const { em, por } = c.conferido as Record<string, unknown>;
    const data = new Date(String(em));
    if (Number.isNaN(data.getTime())) return { erro: "Data do pagamento conferido inválida." };
    conferido = { em: data, por: String(por ?? "Núcleo").slice(0, 120) || "Núcleo" };
  }
  return { comprovante, conferido };
}

// situação da ficha depois do "conferido" do núcleo: conferiu, a pendente vira OK (a regra do PIX sem comprovante vale);
// desfez, a OK volta para pendente. Cancelada fica como está.
export function situacaoComConferido(atual: string, conferidoAntes: boolean, conferidoAgora: boolean): string {
  if (conferidoAgora && !conferidoAntes && atual === "PENDENTE") return "OK";
  if (!conferidoAgora && conferidoAntes && atual === "OK") return "PENDENTE";
  return atual;
}

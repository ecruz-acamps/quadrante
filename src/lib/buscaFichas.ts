// Busca na lista de Fichas (Neocampistas): nome, núcleo e tribo sem diferenciar acentos e maiúsculas;
// número da ficha exato; CPF e telefone pelos dígitos (com ou sem pontuação). Várias palavras: todas precisam aparecer.

type FichaBusca = {
  numero: number;
  nome: string;
  nucleo: string | null;
  cpf: string | null;
  celular: string | null;
  tribo?: { nome: string } | null;
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const digitos = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

export function fichaCasaBusca(f: FichaBusca, termo: string): boolean {
  const q = termo.trim();
  if (!q) return true;
  const d = digitos(q);
  // só números (com ou sem pontuação): nº da ficha, CPF ou telefone
  if (d && /^[\d\s.()\-/+]+$/.test(q)) {
    if (String(f.numero) === d) return true;
    if (d.length >= 3 && (digitos(f.cpf).includes(d) || digitos(f.celular).includes(d))) return true;
    return false;
  }
  const texto = semAcento([f.nome, f.nucleo ?? "", f.tribo?.nome ?? ""].join(" "));
  return semAcento(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((p) => texto.includes(p));
}

export function filtrarFichas<T extends FichaBusca>(fichas: T[], termo: string): T[] {
  return termo.trim() ? fichas.filter((f) => fichaCasaBusca(f, termo)) : fichas;
}

// Campos de busca do alerta de parentesco/amizade: fichas (nome ou nº) e líderes (só nome).
export type OpcaoAlerta = { valor: string; rotulo: string; grupo: string; nome: string; numero?: number };

export function filtrarOpcoes(opcoes: OpcaoAlerta[], termo: string): OpcaoAlerta[] {
  const q = termo.trim();
  if (!q) return opcoes;
  const soNumero = /^[\d\s.()\-/+]+$/.test(q);
  return opcoes.filter((o) =>
    o.numero !== undefined
      ? fichaCasaBusca({ numero: o.numero, nome: o.nome, nucleo: null, cpf: null, celular: null }, q)
      : !soNumero &&
        semAcento(q)
          .split(/\s+/)
          .every((p) => semAcento(o.nome).includes(p)),
  );
}

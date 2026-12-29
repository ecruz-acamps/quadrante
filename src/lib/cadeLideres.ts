// Cade dos líderes: depois do acampamento, o quarteto de líderes de cada tribo avalia os seus campistas por um link da
// tribo (sem identificação: quem tem o link preenche). Regras puras (sem banco).

export const MAX_POS_ENCONTROS = 5;

// os setores do modelo em papel (a ordem é a da tabela)
export const SETORES_INDICACAO = [
  "Líder", "Secretaria", "Teatro/Animação", "Música", "Cozinha", "Manutenção", "Tropa", "Cantinho", "Farmácia", "Ligação", "Capela",
] as const;

export const COMUNIDADE = [
  { valor: "SIM", nome: "Sim" },
  { valor: "NAO", nome: "Não" },
  { valor: "NAO_SEI", nome: "Não sei" },
] as const;
export const nomeComunidade = (v: string | null | undefined) => COMUNIDADE.find((c) => c.valor === v)?.nome ?? null;

export type AvaliacaoCampista = { posEncontros: number | null; comunidade: string | null; setores: string[]; observacao: string | null };
export type EntradaCampista = { posEncontros?: string; comunidade?: string; setores?: string[]; observacao?: string };

export const LIMITE_OBSERVACAO = 300;

// valores fora das opções são ignorados (o formulário só oferece as opções); tudo em branco = sem avaliação
export function lerAvaliacao(e: EntradaCampista): AvaliacaoCampista {
  const pe = (e.posEncontros ?? "").trim();
  const n = /^\d+$/.test(pe) ? Number(pe) : NaN;
  const comunidade = COMUNIDADE.some((c) => c.valor === e.comunidade) ? e.comunidade! : null;
  const setores = SETORES_INDICACAO.filter((s) => (e.setores ?? []).includes(s));
  const observacao = (e.observacao ?? "").trim().slice(0, LIMITE_OBSERVACAO) || null;
  return { posEncontros: Number.isInteger(n) && n >= 0 && n <= MAX_POS_ENCONTROS ? n : null, comunidade, setores, observacao };
}

export const avaliacaoVazia = (a: AvaliacaoCampista) => a.posEncontros == null && a.comunidade == null && a.setores.length === 0 && !a.observacao;

export function lerSetores(json: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// "TRIBO ROXA" -> "Roxa"
export function corDaTribo(nome: string): string {
  const c = nome.replace(/^TRIBO\s+/i, "").trim().toLowerCase();
  return c.replace(/(^|\s)\S/g, (l) => l.toUpperCase());
}

// resumo curto para listas: "3/5 pós · comunidade: Sim · Cozinha, Teatro/Animação"
export function resumoAvaliacao(a: { posEncontros: number | null; comunidade: string | null; setores: string[] }): string {
  const partes: string[] = [];
  if (a.posEncontros != null) partes.push(`${a.posEncontros}/${MAX_POS_ENCONTROS} pós-encontros`);
  const c = nomeComunidade(a.comunidade);
  if (c) partes.push(`comunidade: ${c}`);
  if (a.setores.length) partes.push(a.setores.join(", "));
  return partes.join(" · ");
}

// Ordena missões pela edição extraída do nome ("1 FAC Anitapolis" → 1, "22° Acampamento Sênior" → 22).
// O campo `ano` não é usado para nada (decisão do usuário, 2026-07-08).
export function edicaoDe(nome: string): number {
  const m = nome.trim().match(/^(\d+)/);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

export function ordenarPorEdicao<T extends { nome: string; id: number }>(missoes: T[]): T[] {
  return [...missoes].sort((a, b) => edicaoDe(a.nome) - edicaoDe(b.nome) || a.id - b.id);
}

export const ROTULO_TIPO_MISSAO: Record<string, string> = { MIRIM: "Mirim", FAC: "FAC", JUVENIL: "Juvenil", SENIOR: "Sênior", CASAIS: "Casais" };

type MissaoOrdenavel = { id: number; nome: string; tipo: string; ordem?: number | null };

// Ordem automática: um grupo por tipo (o tipo da missão mais recente primeiro) e, dentro dele, da edição mais nova
// para a mais antiga (25º, 24º, 23º…). Missões sem número no nome ("MISSÕES INTERNACIONAIS") vão para o fim do grupo.
function ordemAutomatica<T extends MissaoOrdenavel>(missoes: T[]): T[] {
  const porTipo = new Map<string, T[]>();
  for (const m of missoes) porTipo.set(m.tipo, [...(porTipo.get(m.tipo) ?? []), m]);
  const semNumero = Number.MAX_SAFE_INTEGER;
  const ordem = (a: T, b: T) => {
    const ea = edicaoDe(a.nome), eb = edicaoDe(b.nome);
    if ((ea === semNumero) !== (eb === semNumero)) return ea === semNumero ? 1 : -1;
    if (ea === semNumero) return a.nome.localeCompare(b.nome, "pt-BR");
    return eb - ea || b.id - a.id;
  };
  return [...porTipo.values()]
    .map((lista) => ({ lista: [...lista].sort(ordem), recente: Math.max(...lista.map((m) => m.id)) }))
    .sort((a, b) => b.recente - a.recente)
    .flatMap((g) => g.lista);
}

// Ordem das missões nas listas (Missões e Trocar missão). Sem ordem escolhida à mão, a automática. Com ela, as
// missões ainda sem posição (criadas depois) vêm primeiro, na ordem automática, e depois as ordenadas à mão.
export function ordenarMissoes<T extends MissaoOrdenavel>(missoes: T[]): T[] {
  const semOrdem = missoes.filter((m) => m.ordem == null);
  const comOrdem = missoes.filter((m) => m.ordem != null).sort((a, b) => a.ordem! - b.ordem! || a.id - b.id);
  return [...ordemAutomatica(semOrdem), ...comOrdem];
}

// Trocar missão: um grupo por tipo, na ordem em que os tipos aparecem em ordenarMissoes
export function gruposDeMissoes<T extends MissaoOrdenavel>(missoes: T[]) {
  const grupos = new Map<string, T[]>();
  for (const m of ordenarMissoes(missoes)) grupos.set(m.tipo, [...(grupos.get(m.tipo) ?? []), m]);
  return [...grupos.entries()].map(([tipo, lista]) => ({ tipo, rotulo: ROTULO_TIPO_MISSAO[tipo] ?? tipo, missoes: lista }));
}

export type Movimento = "topo" | "cima" | "baixo" | "fim";

// move um id na lista: uma posição para cima/baixo ou direto para o topo/fim
export function moverNaLista(ids: number[], id: number, mov: Movimento): number[] {
  const i = ids.indexOf(id);
  if (i < 0) return ids;
  const resto = ids.filter((x) => x !== id);
  const destino = mov === "topo" ? 0 : mov === "fim" ? resto.length : mov === "cima" ? Math.max(0, i - 1) : Math.min(resto.length, i + 1);
  return [...resto.slice(0, destino), id, ...resto.slice(destino)];
}

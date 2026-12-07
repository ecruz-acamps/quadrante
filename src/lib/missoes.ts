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

// Lista de "Trocar missão": um grupo por tipo (o tipo da missão mais recente primeiro) e, dentro dele, da edição mais
// nova para a mais antiga (25º, 24º, 23º…). Missões sem número no nome ("MISSÕES INTERNACIONAIS") vão para o fim do grupo.
export function gruposDeMissoes<T extends { id: number; nome: string; tipo: string }>(missoes: T[]) {
  const porTipo = new Map<string, T[]>();
  for (const m of missoes) porTipo.set(m.tipo, [...(porTipo.get(m.tipo) ?? []), m]);
  const semNumero = Number.MAX_SAFE_INTEGER;
  const ordem = (a: T, b: T) => {
    const ea = edicaoDe(a.nome), eb = edicaoDe(b.nome);
    if ((ea === semNumero) !== (eb === semNumero)) return ea === semNumero ? 1 : -1;
    if (ea === semNumero) return a.nome.localeCompare(b.nome, "pt-BR");
    return eb - ea || b.id - a.id;
  };
  return [...porTipo.entries()]
    .map(([tipo, lista]) => ({ tipo, rotulo: ROTULO_TIPO_MISSAO[tipo] ?? tipo, missoes: [...lista].sort(ordem), recente: Math.max(...lista.map((m) => m.id)) }))
    .sort((a, b) => b.recente - a.recente)
    .map(({ tipo, rotulo, missoes }) => ({ tipo, rotulo, missoes }));
}

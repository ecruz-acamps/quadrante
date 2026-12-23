// Núcleo pequeno: tem até NUCLEO_PEQUENO_ATE fichas na missão (8: com as 8 tribos, cabe uma ficha dele em cada). É recomendado (não proibido) que as fichas de
// um núcleo pequeno não fiquem na mesma tribo: quem veio de um grupo pequeno tende a ficar junto e não se enturmar.
// A tela de Tribos avisa (em amarelo, sem travar) e o sorteio evita juntar quando consegue sem desequilibrar as tribos.

export const NUCLEO_PEQUENO_ATE = 8;

const chave = (nucleo: string | null | undefined) => (nucleo ?? "").trim();

// núcleos com até NUCLEO_PEQUENO_ATE fichas na missão (nome -> quantidade de fichas)
export function nucleosPequenos(fichas: { nucleo: string | null }[]): Map<string, number> {
  const contagem = new Map<string, number>();
  for (const f of fichas) {
    const n = chave(f.nucleo);
    if (n) contagem.set(n, (contagem.get(n) ?? 0) + 1);
  }
  return new Map([...contagem].filter(([, qtd]) => qtd <= NUCLEO_PEQUENO_ATE));
}

export type FichaComNucleo = { id: number; numero: number; nome: string; nucleo: string | null; triboId: number | null };

// fichas de núcleo pequeno que dividem a tribo com outra do mesmo núcleo: por ficha, o texto da recomendação
export function mesmoNucleoPequenoNasTribos(fichas: FichaComNucleo[], pequenos: Map<string, number>): Map<number, string> {
  const grupos = new Map<string, FichaComNucleo[]>();
  for (const f of fichas) {
    const n = chave(f.nucleo);
    if (f.triboId == null || !pequenos.has(n)) continue;
    const k = `${f.triboId}|${n}`;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }
  const avisos = new Map<number, string>();
  for (const grupo of grupos.values()) {
    if (grupo.length < 2) continue;
    const n = chave(grupo[0].nucleo);
    for (const f of grupo) {
      const outros = grupo.filter((o) => o.id !== f.id).map((o) => `#${o.numero} ${o.nome}`).join(", ");
      avisos.set(f.id, `mesmo núcleo pequeno (${n}, ${pequenos.get(n)} fichas) que ${outros}`);
    }
  }
  return avisos;
}

// a tribo já tem alguém do mesmo núcleo pequeno da ficha?
export function temMesmoNucleoPequeno(nucleo: string | null, membros: Iterable<string | null>, pequenos: Map<string, number>): boolean {
  const n = chave(nucleo);
  if (!pequenos.has(n)) return false;
  for (const m of membros) if (chave(m) === n) return true;
  return false;
}

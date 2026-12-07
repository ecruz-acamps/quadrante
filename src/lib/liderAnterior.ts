// Quem foi LÍDER (setor LÍDERES) numa missão não serve na missão seguinte do mesmo tipo sem a liberação do padre
// (ex.: líder no 11º Sênior → 12º Sênior pede o código de liberação do Discord, como a geladeira).
import { edicaoDe } from "./missoes";

export type MissaoOrdem = { id: number; nome: string; tipo: string; anoCalendario: number | null; mes: number | null };

// ordem das missões: pela data (ano e mês) quando as duas têm; senão pela edição no nome; empate pelo id
export function compararMissoes(a: MissaoOrdem, b: MissaoOrdem): number {
  const ta = a.anoCalendario != null ? a.anoCalendario * 12 + (a.mes ?? 0) : null;
  const tb = b.anoCalendario != null ? b.anoCalendario * 12 + (b.mes ?? 0) : null;
  if (ta != null && tb != null && ta !== tb) return ta - tb;
  return edicaoDe(a.nome) - edicaoDe(b.nome) || a.id - b.id;
}

// a missão do mesmo tipo que vem logo antes do destino (ou null se o destino é a primeira)
export function missaoAnteriorDoTipo<T extends MissaoOrdem>(destino: MissaoOrdem, missoes: T[]): T | null {
  let anterior: T | null = null;
  for (const m of missoes) {
    if (m.id === destino.id || m.tipo !== destino.tipo) continue;
    if (compararMissoes(m, destino) >= 0) continue;
    if (!anterior || compararMissoes(m, anterior) > 0) anterior = m;
  }
  return anterior;
}

export const textoLiderAnterior = (missaoNome: string) =>
  `Foi LÍDER em ${missaoNome}: para servir nesta missão precisa da liberação do padre (ou que ${missaoNome} seja encerrada).`;

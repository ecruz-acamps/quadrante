// Alertas de parentesco/amizade nas tribos.
// - Ficha ↔ ficha: as duas não podem ficar na mesma tribo.
// - Ficha ↔ líder (servo do setor LÍDERES): a ficha não pode ficar na tribo que esse líder lidera, porque o líder
//   conhece o neocampista.

// valor do campo "Não pode ficar na mesma tribo que": "ficha:12" ou "lider:7" (número sozinho = ficha, como antes)
export type AlvoAlerta = { tipo: "ficha" | "lider"; id: number };

export function lerAlvoAlerta(valor: string): AlvoAlerta | null {
  const v = valor.trim();
  const m = /^(ficha|lider):(\d+)$/.exec(v) ?? (/^\d+$/.test(v) ? ["", "ficha", v] : null);
  if (!m) return null;
  const id = Number(m[2]);
  return Number.isInteger(id) && id > 0 ? { tipo: m[1] as AlvoAlerta["tipo"], id } : null;
}

// tribos em que a ficha não pode entrar por causa dos líderes que a conhecem
export function tribosProibidasPorLideres(servosQueConhecem: Iterable<number>, lideres: { triboId: number; servoId: number }[]): Set<number> {
  const conhecem = new Set(servosQueConhecem);
  return new Set(lideres.filter((l) => conhecem.has(l.servoId)).map((l) => l.triboId));
}

// Conflitos que já estão nas tribos: o sorteio, o alocar e o mover não deixam criar, mas eles aparecem quando o alerta
// é cadastrado depois de a ficha estar na tribo (ou o líder entra depois). Devolve, por ficha, os motivos em texto,
// para a tela de Tribos marcar quem precisa ser movido.
export type FichaNaTribo = { id: number; numero: number; nome: string; triboId: number | null };
export type LiderDaTribo = { triboId: number; servoId: number; nome: string };

export function conflitosNasTribos(
  fichas: FichaNaTribo[],
  lideres: LiderDaTribo[],
  alertasFichas: { origemId: number; alvoId: number }[],
  alertasLider: { fichaId: number; servoId: number }[],
): Map<number, string[]> {
  const porId = new Map(fichas.map((f) => [f.id, f]));
  const conflitos = new Map<number, string[]>();
  const anotar = (fichaId: number, motivo: string) => {
    const lista = conflitos.get(fichaId) ?? [];
    if (!lista.includes(motivo)) lista.push(motivo);
    conflitos.set(fichaId, lista);
  };
  for (const a of alertasFichas) {
    const x = porId.get(a.origemId);
    const y = porId.get(a.alvoId);
    if (!x || !y || x.triboId == null || x.triboId !== y.triboId) continue;
    anotar(x.id, `parente/amigo de #${y.numero} ${y.nome}`);
    anotar(y.id, `parente/amigo de #${x.numero} ${x.nome}`);
  }
  for (const a of alertasLider) {
    const f = porId.get(a.fichaId);
    if (!f || f.triboId == null) continue;
    for (const l of lideres) if (l.triboId === f.triboId && l.servoId === a.servoId) anotar(f.id, `o líder ${l.nome} conhece`);
  }
  return conflitos;
}

"use server";

// Bloqueio para sempre (só o SUPER): a pessoa não entra como servo em nenhuma missão, nem com código de liberação.
// As travas estão onde um servo é criado ou volta a Ativo (actions.ts e servirCandidatos.ts, via bloqueio.ts).
import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import { db } from "./db";
import { podeBloquear, validarMotivoBloqueio } from "./bloqueioRegras";

type Resultado = { ok: true } | { erro: string };

function revalidar(pessoaId: number) {
  for (const p of [`/pessoas/${pessoaId}`, "/pessoas", "/servos", "/candidatos", "/meu-setor"]) revalidatePath(p);
}

export async function bloquearPessoa(pessoaId: number, motivoBruto: string): Promise<Resultado> {
  const usuario = await requireUser();
  if (!podeBloquear(usuario.role)) return { erro: "Só o SUPER bloqueia uma pessoa." };
  if (!Number.isSafeInteger(pessoaId) || pessoaId <= 0) return { erro: "Pessoa inválida." };
  const v = validarMotivoBloqueio(motivoBruto);
  if ("erro" in v) return v;
  const r = await db.pessoa.updateMany({
    where: { id: pessoaId },
    data: { bloqueadaEm: new Date(), bloqueadaPor: usuario.nome, bloqueioMotivo: v.motivo },
  });
  if (r.count === 0) return { erro: "Pessoa não encontrada." };
  revalidar(pessoaId);
  return { ok: true };
}

export async function desbloquearPessoa(pessoaId: number): Promise<Resultado> {
  const usuario = await requireUser();
  if (!podeBloquear(usuario.role)) return { erro: "Só o SUPER desbloqueia uma pessoa." };
  if (!Number.isSafeInteger(pessoaId) || pessoaId <= 0) return { erro: "Pessoa inválida." };
  await db.pessoa.updateMany({ where: { id: pessoaId }, data: { bloqueadaEm: null, bloqueadaPor: null, bloqueioMotivo: null } });
  revalidar(pessoaId);
  return { ok: true };
}

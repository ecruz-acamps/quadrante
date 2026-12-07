"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { moverNaLista, ordenarMissoes, type Movimento } from "@/lib/missoes";

const MOVIMENTOS: Movimento[] = ["topo", "cima", "baixo", "fim"];

function revalidar() {
  revalidatePath("/missoes");
  revalidatePath("/", "layout"); // lista "Trocar missão" do menu
}

// botões ⤒ ↑ ↓ ⤓ da lista de Missões: grava a posição de todas (1, 2, 3…) na ordem nova
export async function moverMissaoAction(formData: FormData) {
  await requireRole("SUPER");
  const id = Number(formData.get("id"));
  const mov = String(formData.get("mov")) as Movimento;
  if (!Number.isInteger(id) || id <= 0 || !MOVIMENTOS.includes(mov)) return;
  const missoes = await db.missao.findMany({ select: { id: true, nome: true, tipo: true, ordem: true } });
  const ids = moverNaLista(ordenarMissoes(missoes).map((m) => m.id), id, mov);
  await db.$transaction(ids.map((mid, i) => db.missao.update({ where: { id: mid }, data: { ordem: i + 1 } })));
  revalidar();
}

export async function ordemAutomaticaAction() {
  await requireRole("SUPER");
  await db.missao.updateMany({ data: { ordem: null } });
  revalidar();
}

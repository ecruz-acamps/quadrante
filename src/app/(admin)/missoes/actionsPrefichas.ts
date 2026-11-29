"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { sincronizarMissaoPrefichas } from "@/lib/prefichas";

// Botão "Sincronizar com as pré-fichas" (lista de missões): cria ou atualiza o acampamento lá
export async function sincronizarMissaoAction(formData: FormData) {
  await requireRole("SUPER");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return;
  await sincronizarMissaoPrefichas(id);
  revalidatePath("/missoes");
}

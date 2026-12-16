// Apagar ficha e desistência do neocampista: a regra única usada pelas telas (actions.ts, actionsFichaOnline.ts) e
// pela API do app dos núcleos (api/nucleos). Fora dos arquivos "use server": recebe o nome de quem fez, e não pode
// virar action chamável pelo navegador. Quem chama confere antes a permissão.
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "./db";
import { oneDrive } from "./oneDrive";
import { apagarArquivosDaFicha } from "./fichaArquivos";
import { liberarNumeroOnline, liberarOnlineDoNeocampista } from "./fichaOnline";

async function temOneDrive() {
  return Boolean(await db.integracaoOneDrive.findUnique({ where: { id: 1 }, select: { id: true } }));
}

// Apaga a ficha (alertas juntos) e manda os arquivos dela para a lixeira do OneDrive. "antes" roda na mesma transação.
// Se a ficha veio da ficha online, o número volta a ficar livre lá, com a mesma contra-senha (ver liberarNumeroOnline).
export async function apagarFicha(id: number, antes?: (tx: Prisma.TransactionClient) => Promise<unknown>) {
  const arquivos = await db.fichaArquivo.findMany({ where: { neocampistaId: id } });
  const ficha = await db.neocampista.findUnique({
    where: { id },
    select: { missaoId: true, numero: true, comprovanteDriveId: true, comprovanteItemId: true },
  });
  await db.$transaction(async (tx) => {
    if (antes) await antes(tx);
    await tx.fichaAlerta.deleteMany({ where: { OR: [{ origemId: id }, { alvoId: id }] } });
    await tx.neocampista.delete({ where: { id } });
    if (ficha) await liberarOnlineDoNeocampista(tx, id, ficha.missaoId, ficha.numero);
  });
  revalidatePath("/fichas/online");
  // os arquivos da ficha preenchida e as cópias da tribo vão para a lixeira do OneDrive (dá para recuperar lá)
  if (arquivos.length || ficha?.comprovanteItemId) {
    after(async () => {
      if (!(await temOneDrive())) return;
      const od = oneDrive(db);
      await apagarArquivosDaFicha(arquivos, od).catch(() => {});
      if (ficha?.comprovanteItemId && ficha.comprovanteDriveId) {
        await od.apagar({ driveId: ficha.comprovanteDriveId, id: ficha.comprovanteItemId }).catch(() => {});
      }
    });
  }
}

export function motivoDesistencia(bruto: unknown): { motivo: string } | { erro: string } {
  const motivo = String(bruto ?? "").trim().replace(/\s+/g, " ");
  if (motivo.length < 3) return { erro: "Escreva o motivo da desistência." };
  if (motivo.length > 500) return { erro: "O motivo pode ter no máximo 500 caracteres." };
  return { motivo };
}

function revalidarFichas() {
  revalidatePath("/fichas");
  revalidatePath("/fichas/nucleos");
  revalidatePath("/fichas/online");
  revalidatePath("/tribos");
  revalidatePath("/evangelizacao");
  revalidatePath("/");
}

// ---------- desistência do neocampista (Fichas › Desistiu) ----------
// A ficha é apagada (o número fica livre para quem o núcleo mandar no lugar) e a desistência fica registrada,
// com o motivo, para o relatório aos núcleos.
export async function registrarDesistenciaNeocampista(fichaId: number, motivoBruto: unknown, autor: string): Promise<{ erro?: string }> {
  if (!Number.isSafeInteger(fichaId) || fichaId <= 0) return { erro: "Ficha inválida." };
  const m = motivoDesistencia(motivoBruto);
  if ("erro" in m) return m;
  const f = await db.neocampista.findUnique({
    where: { id: fichaId },
    select: { missaoId: true, numero: true, nucleo: true, nome: true, cpf: true, celular: true, tribo: { select: { nome: true } } },
  });
  if (!f) return { erro: "Ficha não encontrada (talvez já tenha sido apagada)." };
  await apagarFicha(fichaId, (tx) =>
    tx.desistenciaNeocampista.create({
      data: {
        missaoId: f.missaoId,
        numero: f.numero,
        nucleo: f.nucleo,
        nome: f.nome,
        cpf: f.cpf,
        celular: f.celular,
        tribo: f.tribo?.nome ?? null,
        motivo: m.motivo,
        desistiuPor: autor,
      },
    }),
  );
  revalidarFichas();
  return {};
}

// a ficha de Fichas (Neocampistas) criada na confirmação, se ainda existe (null se já foi apagada em Fichas)
export async function neocampistaDaFichaOnline(ficha: { status: string; neocampistaId: number | null }) {
  if (ficha.status !== "CONFIRMADA" || !ficha.neocampistaId) return null;
  const n = await db.neocampista.findUnique({ where: { id: ficha.neocampistaId }, select: { id: true } });
  return n?.id ?? null;
}

// Desistência na ficha online (antes ou depois da conferência): registra a desistência e libera o número com a mesma
// contra-senha, para o núcleo entregar o mesmo cartão a quem for no lugar. Já confirmada e ainda em Fichas: vale a
// desistência de Fichas (apaga a ficha lá e libera o nº aqui).
export async function registrarDesistenciaFichaOnline(fichaOnlineId: number, motivoBruto: unknown, autor: string): Promise<{ erro?: string }> {
  const ficha = await db.fichaOnline.findUnique({ where: { id: fichaOnlineId } });
  if (!ficha) return { erro: "Ficha não encontrada." };
  if (ficha.status === "DISPONIVEL") return { erro: "Esta ficha ainda não foi preenchida." };
  const neo = await neocampistaDaFichaOnline(ficha);
  if (neo) return registrarDesistenciaNeocampista(neo, motivoBruto, autor);
  const m = motivoDesistencia(motivoBruto);
  if ("erro" in m) return m;
  await db.$transaction(async (tx) => {
    await tx.desistenciaNeocampista.create({
      data: {
        missaoId: ficha.missaoId,
        numero: ficha.numero,
        nucleo: ficha.nucleo ?? "—",
        nome: ficha.nome ?? "(sem nome)",
        cpf: ficha.cpf,
        celular: ficha.celular,
        motivo: `${m.motivo} (ficha online${ficha.status === "CONFIRMADA" ? "" : ", antes da conferência"})`,
        desistiuPor: autor,
      },
    });
    await liberarNumeroOnline(tx, ficha.missaoId, ficha.numero);
  });
  revalidarFichas();
  return {};
}

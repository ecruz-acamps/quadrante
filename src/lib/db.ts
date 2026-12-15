import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; walPedido?: boolean };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

// Modo WAL: a réplica contínua da alta disponibilidade (Litestream) exige, e leituras deixam de esperar as gravações.
// Fica gravado no próprio arquivo do banco (vale para todas as conexões dali em diante); pedir de novo não faz nada.
// O tempo de espera por trava (busy_timeout) já vem de 5 s no Prisma.
if (!globalForPrisma.walPedido) {
  globalForPrisma.walPedido = true;
  db.$queryRawUnsafe("PRAGMA journal_mode=WAL").catch(() => {
    // sem banco ainda (build, instalação nova): o instalador e a próxima subida pedem de novo
  });
}

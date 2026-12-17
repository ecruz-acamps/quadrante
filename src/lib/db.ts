import { PrismaClient } from "@prisma/client";
import { TRANSACOES, urlDoBanco } from "./urlBanco";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; walPedido?: boolean };

// uma conexão só (fila de gravação) e esperas maiores: ver urlBanco.ts
export const db =
  globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: urlDoBanco(process.env.DATABASE_URL), transactionOptions: TRANSACOES });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

// Modo WAL: a réplica contínua da alta disponibilidade (Litestream) exige, e leituras deixam de esperar as gravações.
// Fica gravado no próprio arquivo do banco (vale para todas as conexões dali em diante); pedir de novo não faz nada.
if (!globalForPrisma.walPedido) {
  globalForPrisma.walPedido = true;
  db.$queryRawUnsafe("PRAGMA journal_mode=WAL").catch(() => {
    // sem banco ainda (build, instalação nova): o instalador e a próxima subida pedem de novo
  });
}

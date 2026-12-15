// Cópia consistente do banco (VACUUM INTO), também com o banco em modo WAL e o sistema no ar.
// Copiar só o quadrante.db com `cp` perderia o que ainda está no arquivo -wal.
//   tsx scripts/copia-banco.ts <banco> <destino>
import { PrismaClient } from "@prisma/client";
import { criarSnapshot } from "../src/lib/snapshotDb";

const [banco, destino] = process.argv.slice(2);
if (!banco || !destino) {
  console.error("uso: tsx scripts/copia-banco.ts <banco> <destino>");
  process.exit(2);
}
const prisma = new PrismaClient({ datasourceUrl: `file:${banco}` });
criarSnapshot(prisma, destino)
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(`cópia do banco falhou: ${(e as Error).message}`);
    await prisma.$disconnect().catch(() => {});
    process.exit(1);
  });

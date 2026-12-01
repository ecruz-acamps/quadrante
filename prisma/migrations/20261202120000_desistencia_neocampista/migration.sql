-- CreateTable
CREATE TABLE "DesistenciaNeocampista" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "missaoId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "nucleo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" TEXT,
    "celular" TEXT,
    "tribo" TEXT,
    "motivo" TEXT NOT NULL,
    "desistiuEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "desistiuPor" TEXT NOT NULL,
    CONSTRAINT "DesistenciaNeocampista_missaoId_fkey" FOREIGN KEY ("missaoId") REFERENCES "Missao" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DesistenciaNeocampista_missaoId_idx" ON "DesistenciaNeocampista"("missaoId");


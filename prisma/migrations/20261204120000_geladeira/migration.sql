-- CreateTable
CREATE TABLE "GeladeiraPessoa" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pessoaId" INTEGER NOT NULL,
    "ate" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "colocadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "colocadaPor" TEXT NOT NULL,
    "retiradaEm" DATETIME,
    "retiradaPor" TEXT,
    CONSTRAINT "GeladeiraPessoa_pessoaId_fkey" FOREIGN KEY ("pessoaId") REFERENCES "Pessoa" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "GeladeiraPessoa_pessoaId_idx" ON "GeladeiraPessoa"("pessoaId");


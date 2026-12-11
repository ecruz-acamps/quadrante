-- CreateTable
CREATE TABLE "PessoaFoto" (
    "pessoaId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dados" BLOB NOT NULL,
    "versao" TEXT NOT NULL,
    "participanteId" INTEGER NOT NULL,
    "por" TEXT NOT NULL,
    "atualizadaEm" DATETIME NOT NULL,
    CONSTRAINT "PessoaFoto_pessoaId_fkey" FOREIGN KEY ("pessoaId") REFERENCES "Pessoa" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SincronizacaoFotos" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "em" DATETIME NOT NULL,
    "fotos" INTEGER NOT NULL DEFAULT 0,
    "baixadas" INTEGER NOT NULL DEFAULT 0,
    "removidas" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT
);


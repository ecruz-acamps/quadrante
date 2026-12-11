-- CreateTable
CREATE TABLE "FichaOnlineSelfie" (
    "fichaId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dados" BLOB NOT NULL,
    "atualizadaEm" DATETIME NOT NULL,
    CONSTRAINT "FichaOnlineSelfie_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "FichaOnline" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);


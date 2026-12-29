-- Cade dos líderes: o quarteto de cada tribo avalia os seus campistas (pós-encontros, comunidade, setores indicados)
ALTER TABLE "Missao" ADD COLUMN "cadeLideresAberto" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Tribo" ADD COLUMN "cadeSlug" TEXT;

CREATE TABLE "AvaliacaoLider" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "neocampistaId" INTEGER NOT NULL,
    "triboId" INTEGER NOT NULL,
    "posEncontros" INTEGER,
    "comunidade" TEXT,
    "setores" TEXT NOT NULL DEFAULT '[]',
    "observacao" TEXT,
    "atualizadoEm" DATETIME NOT NULL,
    CONSTRAINT "AvaliacaoLider_neocampistaId_fkey" FOREIGN KEY ("neocampistaId") REFERENCES "Neocampista" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AvaliacaoLider_triboId_fkey" FOREIGN KEY ("triboId") REFERENCES "Tribo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AvaliacaoLider_neocampistaId_key" ON "AvaliacaoLider"("neocampistaId");
CREATE INDEX "AvaliacaoLider_triboId_idx" ON "AvaliacaoLider"("triboId");
CREATE UNIQUE INDEX "Tribo_cadeSlug_key" ON "Tribo"("cadeSlug");

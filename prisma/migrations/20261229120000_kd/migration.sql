-- KD (avaliação dos servos depois da missão): perguntas (modelo e por missão), respostas e registro de identificação
ALTER TABLE "Missao" ADD COLUMN "kdSlug" TEXT;
ALTER TABLE "Missao" ADD COLUMN "kdAberto" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Missao" ADD COLUMN "kdAbertoEm" DATETIME;

CREATE TABLE "KdPergunta" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "missaoId" INTEGER,
    "publico" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "obrigatoria" BOOLEAN NOT NULL DEFAULT false,
    "opcoes" TEXT,
    "permiteOutra" BOOLEAN NOT NULL DEFAULT false,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "KdPergunta_missaoId_fkey" FOREIGN KEY ("missaoId") REFERENCES "Missao" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "KdResposta" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "missaoId" INTEGER NOT NULL,
    "servoId" INTEGER NOT NULL,
    "publico" TEXT NOT NULL,
    "setor" TEXT NOT NULL,
    "respostas" TEXT NOT NULL DEFAULT '[]',
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KdResposta_missaoId_fkey" FOREIGN KEY ("missaoId") REFERENCES "Missao" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "KdResposta_servoId_fkey" FOREIGN KEY ("servoId") REFERENCES "Servo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "KdIdentificacao" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "respostaId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "usuarioNome" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KdIdentificacao_respostaId_fkey" FOREIGN KEY ("respostaId") REFERENCES "KdResposta" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "KdIdentificacao_respostaId_idx" ON "KdIdentificacao"("respostaId");
CREATE INDEX "KdPergunta_missaoId_publico_ordem_idx" ON "KdPergunta"("missaoId", "publico", "ordem");
CREATE INDEX "KdResposta_missaoId_publico_idx" ON "KdResposta"("missaoId", "publico");
CREATE UNIQUE INDEX "KdResposta_servoId_key" ON "KdResposta"("servoId");
CREATE UNIQUE INDEX "Missao_kdSlug_key" ON "Missao"("kdSlug");

-- CreateTable
CREATE TABLE "FichaOnline" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "missaoId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "contraSenha" TEXT NOT NULL,
    "nucleo" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DISPONIVEL',
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nome" TEXT,
    "cpf" TEXT,
    "celular" TEXT,
    "dados" TEXT,
    "enviadaEm" DATETIME,
    "ipEnvio" TEXT,
    "aceiteEm" DATETIME,
    "prefichas" TEXT,
    "motivoDevolucao" TEXT,
    "confirmadaEm" DATETIME,
    "confirmadaPor" TEXT,
    "neocampistaId" INTEGER,
    CONSTRAINT "FichaOnline_missaoId_fkey" FOREIGN KEY ("missaoId") REFERENCES "Missao" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Missao" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "ordem" INTEGER,
    "encerradaEm" DATETIME,
    "encerradaPor" TEXT,
    "cercoSlug" TEXT NOT NULL,
    "valorInterna" REAL NOT NULL DEFAULT 160,
    "valorExterna" REAL NOT NULL DEFAULT 80,
    "valorCampista" REAL NOT NULL DEFAULT 300,
    "cercoPublicado" BOOLEAN NOT NULL DEFAULT true,
    "cercoMaxPorHorario" INTEGER NOT NULL DEFAULT 15,
    "mes" INTEGER,
    "anoCalendario" INTEGER,
    "dataInicio" TEXT,
    "dataFim" TEXT,
    "pixChave" TEXT,
    "contatoFinanceiro" TEXT,
    "evangelizacaoFechada" BOOLEAN NOT NULL DEFAULT false,
    "fichasEvangelizacaoLiberadasEm" DATETIME,
    "fichasEvangelizacaoLiberadasPor" TEXT,
    "servirPublicado" BOOLEAN NOT NULL DEFAULT false,
    "servirDatas" TEXT,
    "prefichasAcampamento" TEXT,
    "prefichasSincronizadaEm" DATETIME,
    "prefichasErro" TEXT,
    "prefichasEnviadoEm" DATETIME,
    "prefichasRelatorio" TEXT,
    "fichaOnlinePublicada" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_Missao" ("ano", "anoCalendario", "cercoMaxPorHorario", "cercoPublicado", "cercoSlug", "contatoFinanceiro", "dataFim", "dataInicio", "encerradaEm", "encerradaPor", "evangelizacaoFechada", "fichasEvangelizacaoLiberadasEm", "fichasEvangelizacaoLiberadasPor", "id", "mes", "nome", "ordem", "pixChave", "prefichasAcampamento", "prefichasEnviadoEm", "prefichasErro", "prefichasRelatorio", "prefichasSincronizadaEm", "servirDatas", "servirPublicado", "tipo", "valorCampista", "valorExterna", "valorInterna") SELECT "ano", "anoCalendario", "cercoMaxPorHorario", "cercoPublicado", "cercoSlug", "contatoFinanceiro", "dataFim", "dataInicio", "encerradaEm", "encerradaPor", "evangelizacaoFechada", "fichasEvangelizacaoLiberadasEm", "fichasEvangelizacaoLiberadasPor", "id", "mes", "nome", "ordem", "pixChave", "prefichasAcampamento", "prefichasEnviadoEm", "prefichasErro", "prefichasRelatorio", "prefichasSincronizadaEm", "servirDatas", "servirPublicado", "tipo", "valorCampista", "valorExterna", "valorInterna" FROM "Missao";
DROP TABLE "Missao";
ALTER TABLE "new_Missao" RENAME TO "Missao";
CREATE UNIQUE INDEX "Missao_cercoSlug_key" ON "Missao"("cercoSlug");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "FichaOnline_missaoId_status_idx" ON "FichaOnline"("missaoId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "FichaOnline_missaoId_numero_key" ON "FichaOnline"("missaoId", "numero");


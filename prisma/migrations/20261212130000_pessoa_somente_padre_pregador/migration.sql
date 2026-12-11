-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Pessoa" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nome" TEXT NOT NULL,
    "cpf" TEXT,
    "celular" TEXT,
    "endereco" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "paroquia" TEXT,
    "sexo" TEXT,
    "camiseta" TEXT,
    "email" TEXT,
    "aniversario" TEXT,
    "ocultarNaExportacao" BOOLEAN NOT NULL DEFAULT false,
    "somentePadrePregador" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_Pessoa" ("aniversario", "bairro", "camiseta", "celular", "cidade", "cpf", "email", "endereco", "id", "nome", "ocultarNaExportacao", "paroquia", "sexo") SELECT "aniversario", "bairro", "camiseta", "celular", "cidade", "cpf", "email", "endereco", "id", "nome", "ocultarNaExportacao", "paroquia", "sexo" FROM "Pessoa";
DROP TABLE "Pessoa";
ALTER TABLE "new_Pessoa" RENAME TO "Pessoa";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- Quem já está no Quadrante só como padre ou pregador (todas as participações em DIRETOR ESPIRITUAL ou
-- CONDUÇÃO/PREGADOR) fica marcado: não pode ir para outro setor sem o SUPER.
UPDATE "Pessoa" SET "somentePadrePregador" = true
WHERE EXISTS (SELECT 1 FROM "Servo" s WHERE s."pessoaId" = "Pessoa"."id")
  AND NOT EXISTS (
    SELECT 1 FROM "Servo" s
    WHERE s."pessoaId" = "Pessoa"."id"
      AND UPPER(TRIM(s."setor")) NOT IN ('DIRETOR ESPIRITUAL', 'CONDUÇÃO/PREGADOR', 'CONDUCAO/PREGADOR')
  );

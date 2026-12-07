-- AlterTable
ALTER TABLE "Missao" ADD COLUMN "encerradaEm" DATETIME;
ALTER TABLE "Missao" ADD COLUMN "encerradaPor" TEXT;


-- Missões que já existiam: todas as que têm neocampistas ficam encerradas (pós-encontros já feitos), menos a mais
-- recente de cada tipo (maior ano; empate pelo id), que segue em pós-encontros até alguém clicar em "Encerrar missão".
-- Missões sem neocampistas ficam abertas (não travam ninguém).
UPDATE "Missao" SET "encerradaEm" = CURRENT_TIMESTAMP, "encerradaPor" = 'Sistema (missão anterior à trava dos pós-encontros)'
WHERE EXISTS (SELECT 1 FROM "Neocampista" n WHERE n."missaoId" = "Missao"."id")
  AND EXISTS (
    SELECT 1 FROM "Missao" m2
    WHERE m2."tipo" = "Missao"."tipo"
      AND EXISTS (SELECT 1 FROM "Neocampista" n2 WHERE n2."missaoId" = m2."id")
      AND (m2."ano" > "Missao"."ano" OR (m2."ano" = "Missao"."ano" AND m2."id" > "Missao"."id"))
  );

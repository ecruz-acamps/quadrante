-- "Serviu" passa a contar só para servos ATIVO em missão encerrada. A trava dos pós-encontros encerrou apenas as
-- missões antigas que tinham neocampistas; as importadas sem neocampistas ficaram abertas e zerariam o histórico.
-- Encerra as missões ainda abertas sem neocampistas quando já existe uma missão mais nova do mesmo tipo (maior ano)
-- que já aconteceu (tem neocampistas ou já foi encerrada). A missão mais recente de cada tipo não é tocada.
UPDATE "Missao" SET "encerradaEm" = CURRENT_TIMESTAMP, "encerradaPor" = 'Sistema (missão anterior, já concluída)'
WHERE "encerradaEm" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "Neocampista" n WHERE n."missaoId" = "Missao"."id")
  AND EXISTS (
    SELECT 1 FROM "Missao" m2
    WHERE m2."tipo" = "Missao"."tipo"
      AND m2."ano" > "Missao"."ano"
      AND (m2."encerradaEm" IS NOT NULL OR EXISTS (SELECT 1 FROM "Neocampista" n2 WHERE n2."missaoId" = m2."id"))
  );

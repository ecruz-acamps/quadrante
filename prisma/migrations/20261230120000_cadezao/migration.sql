-- Cadezão (substitui o KD): respostas identificadas, entregues ao sistema de Governança; aqui só quem respondeu.
-- O registro de identificação deixa de existir (as respostas não são mais lidas no Quadrante).
DROP TABLE IF EXISTS "KdIdentificacao";
ALTER TABLE "KdResposta" ADD COLUMN "enviadaEm" DATETIME;
ALTER TABLE "KdResposta" ADD COLUMN "envioErro" TEXT;
CREATE INDEX "KdResposta_enviadaEm_idx" ON "KdResposta"("enviadaEm");
-- as perguntas antigas do KD saem (modelo e cópias de missões sem resposta); o modelo do Cadezão é criado pelo sistema
DELETE FROM "KdPergunta" WHERE "missaoId" IS NULL OR "missaoId" NOT IN (SELECT "missaoId" FROM "KdResposta");

-- bloqueio para sempre (só o SUPER): a pessoa não entra como servo em nenhuma missão, nem com código de liberação
ALTER TABLE "Pessoa" ADD COLUMN "bloqueadaEm" DATETIME;
ALTER TABLE "Pessoa" ADD COLUMN "bloqueadaPor" TEXT;
ALTER TABLE "Pessoa" ADD COLUMN "bloqueioMotivo" TEXT;

-- comprovante do Pix e "pagamento conferido" que chegam do app dos núcleos (src/lib/nucleosApi.ts)
ALTER TABLE "Neocampista" ADD COLUMN "comprovanteApp" INTEGER;
ALTER TABLE "Neocampista" ADD COLUMN "pagamentoConferidoApp" DATETIME;
ALTER TABLE "Neocampista" ADD COLUMN "pagamentoConferidoAppPor" TEXT;

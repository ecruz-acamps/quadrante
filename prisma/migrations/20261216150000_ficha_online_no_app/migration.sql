-- ficha online da missão feita no app dos núcleos (fichas-online)
ALTER TABLE "Missao" ADD COLUMN "fichaOnlineNoApp" BOOLEAN NOT NULL DEFAULT false;

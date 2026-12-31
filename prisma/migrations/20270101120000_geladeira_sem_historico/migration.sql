-- Geladeira: quem é tirado antes do prazo (ou teve a geladeira substituída) não fica no histórico
DELETE FROM "GeladeiraPessoa" WHERE "retiradaEm" IS NOT NULL;

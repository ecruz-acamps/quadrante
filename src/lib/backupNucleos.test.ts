import { test } from "node:test";
import assert from "node:assert/strict";
import { bancoDoAppDosNucleos } from "./backupNucleos";

test("backup do app dos núcleos: acha o banco pelo DATABASE_URL do .env dele", () => {
  const dir = "/opt/quadrante-nucleos";
  assert.equal(bancoDoAppDosNucleos(dir, 'AUTH_SECRET="x"\nDATABASE_URL="file:./nucleos.db"\n'), "/opt/quadrante-nucleos/prisma/nucleos.db");
  assert.equal(bancoDoAppDosNucleos(dir, "DATABASE_URL=file:/srv/n.db?connection_limit=1"), "/srv/n.db");
  assert.equal(bancoDoAppDosNucleos(dir, "DATABASE_URL='file:../dados/n.db'"), "/opt/quadrante-nucleos/dados/n.db");
  assert.equal(bancoDoAppDosNucleos(dir, 'DATABASE_URL="postgresql://h/db"'), null);
  assert.equal(bancoDoAppDosNucleos(dir, 'AUTH_SECRET="x"'), null);
  assert.equal(bancoDoAppDosNucleos(dir, '# DATABASE_URL="file:./velho.db"\nDATABASE_URL="file:./nucleos.db"'), "/opt/quadrante-nucleos/prisma/nucleos.db");
});

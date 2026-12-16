import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { criarBancoTemporario } from "./testdb";

const banco = criarBancoTemporario();
process.env.DATABASE_URL = banco.url;
delete process.env.PREFICHAS_URL;

type Db = typeof import("./db").db;
let db: Db;
let f: typeof import("./fichaOnline");

before(async () => {
  db = (await import("./db")).db;
  f = await import("./fichaOnline");
});
after(async () => {
  await db?.$disconnect();
  banco.limpar();
});

test("CPF já usado em outra ficha da missão (online ou em Fichas)", async () => {
  const m = await db.missao.create({ data: { nome: "26º Sênior", tipo: "SENIOR", ano: 2027, cercoSlug: "fo-26" } });
  await db.fichaOnline.createMany({ data: [1, 2, 3].map((numero) => ({ missaoId: m.id, numero, contraSenha: "" })) });
  await db.fichaOnline.update({ where: { missaoId_numero: { missaoId: m.id, numero: 1 } }, data: { status: "ENVIADA", cpf: "52998224725" } });
  await db.neocampista.create({ data: { missaoId: m.id, numero: 7, nucleo: "ANGELINA", nome: "Fulano", cpf: "11144477735" } });
  assert.equal(await f.cpfEmOutraFicha(db, m.id, 2, "52998224725"), 1);
  assert.equal(await f.cpfEmOutraFicha(db, m.id, 1, "52998224725"), null); // a própria ficha
  assert.equal(await f.cpfEmOutraFicha(db, m.id, 2, "11144477735"), 7);
  assert.equal(await f.cpfEmOutraFicha(db, m.id, 2, "39053344705"), null);
});

test("sem a integração ligada, o CPF fica como não conferido (não impede enviar)", async () => {
  const c = await f.conferirCpfPrefichas(1, "52998224725");
  assert.equal(c.situacao, "NAO_CONFERIDA");
});

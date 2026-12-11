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

test("gera números com contra-senha sem duplicar; contra-senha confere com hífen e minúsculas", async () => {
  const m = await db.missao.create({ data: { nome: "25º Sênior", tipo: "SENIOR", ano: 2027, cercoSlug: "fo-25" } });
  assert.deepEqual(await f.gerarFichasOnline(db, m.id, 1, 5, "ANGELINA"), { criadas: 5, jaExistiam: 0 });
  assert.deepEqual(await f.gerarFichasOnline(db, m.id, 4, 8, null), { criadas: 3, jaExistiam: 2 });
  const fichas = await db.fichaOnline.findMany({ where: { missaoId: m.id }, orderBy: { numero: "asc" } });
  assert.deepEqual(fichas.map((x) => x.numero), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(fichas[3].nucleo, "ANGELINA"); // o 4 já existia: continua do primeiro núcleo
  assert.equal(new Set(fichas.map((x) => x.contraSenha)).size, 8);

  const cs = fichas[0].contraSenha;
  const digitada = `${cs.slice(0, 4).toLowerCase()}-${cs.slice(4)}`;
  assert.equal((await f.fichaPelaContraSenha(db, m.id, 1, digitada))?.numero, 1);
  assert.equal(await f.fichaPelaContraSenha(db, m.id, 2, cs), null); // contra-senha de outro número
  assert.equal(await f.fichaPelaContraSenha(db, m.id, 1, "ABCD"), null);
  assert.equal(await f.fichaPelaContraSenha(db, m.id, 99, cs), null);
});

test("CPF já usado em outra ficha da missão (online ou em Fichas)", async () => {
  const m = await db.missao.create({ data: { nome: "26º Sênior", tipo: "SENIOR", ano: 2027, cercoSlug: "fo-26" } });
  await f.gerarFichasOnline(db, m.id, 1, 3, null);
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

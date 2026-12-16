import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { criarBancoTemporario } from "./testdb";

const banco = criarBancoTemporario();
process.env.DATABASE_URL = banco.url;
delete process.env.PREFICHAS_URL;
const CHAVE = "nqk_" + "A".repeat(40);
process.env.NUCLEOS_API_CHAVE = CHAVE;
process.env.TUNEL_HOSTNAME = "q.exemplo.org";

type Db = typeof import("./db").db;
let db: Db;
let api: typeof import("./nucleosApi");
let missaoId = 0;

before(async () => {
  db = (await import("./db")).db;
  api = await import("./nucleosApi");
  const m = await db.missao.create({ data: { nome: "25º Sênior", tipo: "SENIOR", ano: 2027, cercoSlug: "sen-25", fichaOnlinePublicada: true } });
  missaoId = m.id;
  // fechada e encerrada: não aparece
  const velha = await db.missao.create({ data: { nome: "24º Sênior", tipo: "SENIOR", ano: 2026, cercoSlug: "sen-24", encerradaEm: new Date() } });
  await db.fichaOnline.create({ data: { missaoId: velha.id, numero: 1, contraSenha: "ABCDEFGH", nucleo: "ANGELINA" } });
  const dados = JSON.stringify({ nome: "Ana Souza", cpf: "52998224725" });
  await db.fichaOnline.createMany({
    data: [
      { missaoId, numero: 1, contraSenha: "AAAAAAAA", nucleo: "ANGELINA" },
      { missaoId, numero: 2, contraSenha: "BBBBBBBB", nucleo: "ANGELINA", status: "ENVIADA", nome: "Ana Souza", dados },
      { missaoId, numero: 3, contraSenha: "CCCCCCCC", nucleo: "ANGELINA" },
      { missaoId, numero: 4, contraSenha: "DDDDDDDD", nucleo: "ANGELINA" },
      { missaoId, numero: 5, contraSenha: "EEEEEEEE", nucleo: "FLORIANOPOLIS", status: "ENVIADA", nome: "Bia", dados },
    ],
  });
  const neo = await db.neocampista.create({ data: { missaoId, numero: 6, nucleo: "ANGELINA", nome: "Caio Lima", pagamento: "PIX", situacao: "PENDENTE" } });
  await db.fichaOnline.create({
    data: { missaoId, numero: 6, contraSenha: "FFFFFFFF", nucleo: "ANGELINA", status: "CONFIRMADA", nome: "Caio Lima", dados, neocampistaId: neo.id },
  });
  await db.neocampista.create({ data: { missaoId, numero: 3, nucleo: "ANGELINA", nome: "Papel" } }); // nº 3 usado no papel
  await db.desistenciaNeocampista.create({ data: { missaoId, numero: 4, nucleo: "ANGELINA", nome: "Dani", motivo: "viagem", desistiuPor: "X" } });
  const f2 = await db.fichaOnline.findUniqueOrThrow({ where: { missaoId_numero: { missaoId, numero: 2 } } });
  await db.fichaOnlineSelfie.create({ data: { fichaId: f2.id, dados: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) } });
});
after(async () => {
  await db?.$disconnect();
  banco.limpar();
});

const pedir = (caminho: string[], conf: { chave?: string | null; usuario?: string | null; metodo?: string } = {}) => {
  const h = new Headers();
  if (conf.chave !== null) h.set("authorization", `Bearer ${conf.chave ?? CHAVE}`);
  if (conf.usuario !== null) h.set("x-nucleos-usuario", encodeURIComponent(conf.usuario ?? "Maria José"));
  return api.responderNucleos(new Request("http://127.0.0.1:4008/api/nucleos/v1/x", { method: conf.metodo ?? "GET", headers: h }), caminho);
};

test("sem chave, chave errada ou API desligada: recusa", async () => {
  assert.equal((await pedir(["status"], { chave: null })).status, 401);
  assert.equal((await pedir(["status"], { chave: "nqk_" + "B".repeat(40) })).status, 401);
  delete process.env.NUCLEOS_API_CHAVE;
  assert.equal((await pedir(["status"])).status, 503);
  process.env.NUCLEOS_API_CHAVE = CHAVE;
  const r = await pedir(["status"]);
  assert.equal(r.status, 200);
  assert.ok((await r.json()).nucleos.includes("ANGELINA"));
});

test("missões: só as com ficha online aberta ou em andamento", async () => {
  const r = await (await pedir(["missoes"])).json();
  assert.deepEqual(r.missoes.map((m: { nome: string }) => m.nome), ["25º Sênior"]);
  assert.equal(r.missoes[0].fichaOnlineAberta, true);
  assert.equal(r.missoes[0].cercoSlug, undefined);
});

test("fichas do núcleo: situação, pagamento e resumo; nada de outro núcleo", async () => {
  const r = await pedir(["missoes", String(missaoId), "nucleos", "ANGELINA", "fichas"]);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(
    j.fichas.map((f: { numero: number; situacao: string }) => [f.numero, f.situacao]),
    [[1, "NAO_PREENCHIDA"], [2, "AGUARDANDO"], [3, "USADA_NO_PAPEL"], [4, "DESISTIU"], [6, "CONFIRMADA"]],
  );
  assert.equal(j.fichas.find((f: { numero: number }) => f.numero === 6).pagamento, "PIX");
  assert.equal(j.fichas.find((f: { numero: number }) => f.numero === 2).temSelfie, true);
  assert.equal(j.fichas.some((f: { contraSenha?: string }) => f.contraSenha), false);
  assert.deepEqual(j.resumo, { recebidas: 5, preenchidas: 2, aguardando: 1, devolvidas: 0, confirmadas: 1, usadasNoPapel: 1, desistencias: 1, faltam: 2 });
});

test("ficha completa e selfie só do próprio núcleo", async () => {
  const base = ["missoes", String(missaoId), "nucleos", "ANGELINA", "fichas"];
  const f = await (await pedir([...base, "2"])).json();
  assert.equal(f.dados.nome, "Ana Souza");
  assert.equal(f.contraSenha, "BBBB-BBBB");
  const confirmada = await (await pedir([...base, "6"])).json();
  assert.equal(confirmada.contraSenha, null);
  const s = await pedir([...base, "2", "selfie"]);
  assert.equal(s.headers.get("content-type"), "image/jpeg");
  assert.equal((await pedir([...base, "5"])).status, 404); // é de FLORIANOPOLIS
  assert.equal((await pedir([...base, "1", "selfie"])).status, 404);
});

test("pedido de núcleo exige nome de quem fez, núcleo da lista e missão visível", async () => {
  const base = ["missoes", String(missaoId), "nucleos", "ANGELINA", "fichas"];
  assert.equal((await pedir(base, { usuario: null })).status, 400);
  assert.equal((await pedir(["missoes", String(missaoId), "nucleos", "INVENTADO", "fichas"])).status, 404);
  assert.equal((await pedir(["missoes", "999", "nucleos", "ANGELINA", "fichas"])).status, 404);
  assert.equal((await pedir(base, { metodo: "POST" })).status, 405);
});

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { criarBancoTemporario } from "./testdb";

const banco = criarBancoTemporario();
process.env.DATABASE_URL = banco.url;
delete process.env.PREFICHAS_URL;
const CHAVE = "nqk_" + "A".repeat(40);
process.env.NUCLEOS_API_CHAVE = CHAVE;

type Db = typeof import("./db").db;
let db: Db;
let api: typeof import("./nucleosApi");
let missaoId = 0;
let antigaId = 0;

const DADOS = {
  nome: "Ana Souza Lima", redeSocial: null, cep: null, endereco: "Rua A", numeroEndereco: "10", bairro: "Centro", cidade: "Angelina",
  telefoneFixo: null, celular: "48999990000", email: null, nascimento: "1990-05-01", altura: 1.6, peso: null, sexo: "FEMININO",
  batizado: true, primeiraComunhao: false, crismado: false, casouNaIgreja: false, segundaUniao: false, pastoral: null,
  tomaRemedio: false, medicacao: null, alergiaMedicacao: null, restricaoMedica: null, vicio: null, parenteAmigo: null, quemConvidou: null,
  motivo: "Conhecer", camiseta: "M", rg: null, cpf: "52998224725", responsaveis: [], aceiteSaude: true, aceiteLgpd: true, aceiteImagem: true,
  assinatura: "Ana Souza Lima", termosVersao: 2,
};
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
const ficha = (extra: Record<string, unknown> = {}) => ({
  nucleo: "ANGELINA", dados: DADOS, selfie: JPEG, enviadaEm: "2026-12-16T10:00:00Z", aceiteEm: "2026-12-16T10:00:00Z",
  aprovadaEm: "2026-12-16T11:00:00Z", ipEnvio: "1.2.3.4", ...extra,
});

before(async () => {
  db = (await import("./db")).db;
  api = await import("./nucleosApi");
  missaoId = (await db.missao.create({ data: { nome: "25º Sênior", tipo: "SENIOR", ano: 2027, cercoSlug: "sen-25", fichaOnlinePublicada: true } })).id;
  await db.missao.create({ data: { nome: "24º Sênior", tipo: "SENIOR", ano: 2026, cercoSlug: "sen-24", encerradaEm: new Date() } });
  // missão que ainda tem ficha online criada no Quadrante (com contra-senha): precisa migrar antes
  antigaId = (await db.missao.create({ data: { nome: "10º FAC", tipo: "FAC", ano: 2027, cercoSlug: "fac-10" } })).id;
  await db.fichaOnline.create({ data: { missaoId: antigaId, numero: 1, contraSenha: "ABCDEFGH", nucleo: "ANGELINA" } });
  await db.neocampista.create({ data: { missaoId, numero: 3, nucleo: "ANGELINA", nome: "Papel", cpf: "11144477735" } }); // nº 3 no papel
});
after(async () => {
  await db?.$disconnect();
  banco.limpar();
});

const pedir = (caminho: string[], conf: { chave?: string | null; usuario?: string | null; metodo?: string; corpo?: unknown } = {}) => {
  const h = new Headers();
  if (conf.chave !== null) h.set("authorization", `Bearer ${conf.chave ?? CHAVE}`);
  if (conf.usuario !== null) h.set("x-nucleos-usuario", encodeURIComponent(conf.usuario ?? "Maria José"));
  const metodo = conf.metodo ?? (conf.corpo !== undefined ? "POST" : "GET");
  return api.responderNucleos(
    new Request("http://127.0.0.1:4008/api/nucleos/v1/x", { method: metodo, headers: h, body: conf.corpo !== undefined ? JSON.stringify(conf.corpo) : undefined }),
    caminho,
  );
};
const numeros = (lista: [number, string, string][]) => ({ numeros: lista.map(([numero, nucleo, situacao]) => ({ numero, nucleo, situacao })) });
const linhas = async () =>
  (await db.fichaOnline.findMany({ where: { missaoId }, orderBy: { numero: "asc" } })).map((f) => [f.numero, f.nucleo, f.status, f.contraSenha]);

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

test("missões: as não encerradas, com o que a ficha pública mostra", async () => {
  const r = await (await pedir(["missoes"])).json();
  assert.deepEqual(r.missoes.map((m: { nome: string }) => m.nome).sort(), ["10º FAC", "25º Sênior"]);
  const m = r.missoes.find((x: { nome: string }) => x.nome === "25º Sênior");
  assert.equal(m.slug, "sen-25");
  assert.equal(m.valor, 300);
});

test("números: espelha o app sem contra-senha e fecha a ficha online antiga", async () => {
  const r = await pedir(["missoes", String(missaoId), "numeros"], {
    corpo: numeros([[1, "ANGELINA", "DISPONIVEL"], [2, "ANGELINA", "PREENCHIDA"], [3, "ANGELINA", "DISPONIVEL"], [4, "FLORIANOPOLIS", "DISPONIVEL"]]),
  });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(j.usadasNoPapel, [3]);
  assert.deepEqual(j.liberadas, []);
  assert.deepEqual(await linhas(), [
    [1, "ANGELINA", "DISPONIVEL", ""], [2, "ANGELINA", "ENVIADA", ""], [3, "ANGELINA", "DISPONIVEL", ""], [4, "FLORIANOPOLIS", "DISPONIVEL", ""],
  ]);
  const m = await db.missao.findUniqueOrThrow({ where: { id: missaoId } });
  assert.equal(m.fichaOnlineNoApp, true);
  assert.equal(m.fichaOnlinePublicada, false);
  // número excluído no app some daqui
  await pedir(["missoes", String(missaoId), "numeros"], {
    corpo: numeros([[1, "ANGELINA", "DISPONIVEL"], [2, "ANGELINA", "PREENCHIDA"], [3, "ANGELINA", "DISPONIVEL"]]),
  });
  assert.deepEqual((await linhas()).map((l) => l[0]), [1, 2, 3]);
});

test("números: missão com ficha online criada aqui pede a migração", async () => {
  const r = await pedir(["missoes", String(antigaId), "numeros"], { corpo: numeros([[1, "ANGELINA", "DISPONIVEL"]]) });
  assert.equal(r.status, 409);
  assert.match((await r.json()).mensagem, /Migre/);
  assert.equal((await pedir(["missoes", "999", "numeros"], { corpo: numeros([]) })).status, 404);
  assert.equal((await pedir(["missoes", String(missaoId), "numeros"], { corpo: { numeros: [{ numero: 1, nucleo: "X", situacao: "DISPONIVEL" }] } })).status, 400);
});

test("ficha aprovada vira neocampista pendente, com selfie; reenvio não duplica", async () => {
  const caminho = ["missoes", String(missaoId), "fichas", "2"];
  assert.equal((await pedir(caminho, { corpo: ficha(), usuario: null })).status, 400);
  assert.equal((await pedir(caminho, { corpo: ficha({ dados: { ...DADOS, cpf: "123" } }) })).status, 400);
  const r = await pedir(caminho, { corpo: ficha() });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.jaRecebida, false);
  const neo = await db.neocampista.findUniqueOrThrow({ where: { id: j.neocampistaId } });
  assert.equal(neo.numero, 2);
  assert.equal(neo.nucleo, "ANGELINA");
  assert.equal(neo.situacao, "PENDENTE");
  assert.equal(neo.endereco, "Rua A, 10");
  assert.equal(neo.observacao, "Ficha online");
  const online = await db.fichaOnline.findUniqueOrThrow({ where: { missaoId_numero: { missaoId, numero: 2 } }, include: { selfie: true } });
  assert.equal(online.status, "CONFIRMADA");
  assert.equal(online.confirmadaPor, "Maria José (app dos núcleos)");
  assert.equal(online.contraSenha, "");
  assert.equal(online.selfie?.dados.length, 4);
  assert.equal(JSON.parse(online.prefichas!).situacao, "NAO_CONFERIDA");
  const de2 = await (await pedir(caminho, { corpo: ficha() })).json();
  assert.equal(de2.jaRecebida, true);
  assert.equal(de2.neocampistaId, j.neocampistaId);
  assert.equal(await db.neocampista.count({ where: { missaoId } }), 2);
  // sincronizar depois não mexe na ficha recebida, nem se o app ainda a der como preenchida
  await pedir(["missoes", String(missaoId), "numeros"], { corpo: numeros([[1, "ANGELINA", "DISPONIVEL"], [2, "ANGELINA", "PREENCHIDA"], [3, "ANGELINA", "DISPONIVEL"]]) });
  assert.equal((await db.fichaOnline.findUniqueOrThrow({ where: { missaoId_numero: { missaoId, numero: 2 } } })).status, "CONFIRMADA");
});

test("ficha aprovada: recusa nº de papel de outra pessoa, CPF repetido e outra pessoa no mesmo nº", async () => {
  const papel = await pedir(["missoes", String(missaoId), "fichas", "3"], { corpo: ficha({ dados: { ...DADOS, cpf: "39053344705" } }) });
  assert.equal(papel.status, 409);
  assert.match((await papel.json()).mensagem, /papel/);
  const cpf = await pedir(["missoes", String(missaoId), "fichas", "1"], { corpo: ficha() });
  assert.equal(cpf.status, 409);
  assert.match((await cpf.json()).mensagem, /CPF já está na ficha nº 002/);
  const outra = await pedir(["missoes", String(missaoId), "fichas", "2"], { corpo: ficha({ dados: { ...DADOS, cpf: "39053344705" } }) });
  assert.equal(outra.status, 409);
});

test("desistência no Quadrante depois da aprovação: o app fica sabendo na sincronização", async () => {
  const { registrarDesistenciaNeocampista } = await import("./desistencia");
  const online = await db.fichaOnline.findUniqueOrThrow({ where: { missaoId_numero: { missaoId, numero: 2 } } });
  try {
    await registrarDesistenciaNeocampista(online.neocampistaId!, "Mudou de cidade", "Secretaria");
  } catch {
    /* revalidatePath fora de requisição: a gravação já aconteceu antes */
  }
  assert.equal((await db.fichaOnline.findUniqueOrThrow({ where: { id: online.id } })).status, "DISPONIVEL");
  const j = await (
    await pedir(["missoes", String(missaoId), "numeros"], { corpo: numeros([[1, "ANGELINA", "DISPONIVEL"], [2, "ANGELINA", "APROVADA"], [3, "ANGELINA", "DISPONIVEL"]]) })
  ).json();
  assert.equal(j.liberadas.length, 1);
  assert.equal(j.liberadas[0].numero, 2);
  assert.equal(j.liberadas[0].desistencia.motivo, "Mudou de cidade");
  assert.equal(j.liberadas[0].desistencia.desistiuPor, "Secretaria");
});

test("migração: o app leva as fichas online criadas aqui e depois elas são limpas", async () => {
  const neo = await db.neocampista.create({ data: { missaoId: antigaId, numero: 3, nucleo: "FLORIANOPOLIS", nome: "Bia", cpf: "39053344705", situacao: "OK" } });
  await db.fichaOnline.createMany({
    data: [
      { missaoId: antigaId, numero: 2, contraSenha: "BBBBBBBB", nucleo: "ANGELINA", status: "ENVIADA", nome: "Ana", cpf: "52998224725", dados: "{}" },
      { missaoId: antigaId, numero: 3, contraSenha: "CCCCCCCC", nucleo: null, status: "CONFIRMADA", nome: "Bia", cpf: "39053344705", dados: "{}", neocampistaId: neo.id },
      { missaoId: antigaId, numero: 4, contraSenha: "DDDDDDDD", nucleo: null },
    ],
  });
  const f2 = await db.fichaOnline.findUniqueOrThrow({ where: { missaoId_numero: { missaoId: antigaId, numero: 2 } } });
  await db.fichaOnlineSelfie.create({ data: { fichaId: f2.id, dados: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) } });
  await db.desistenciaNeocampista.create({ data: { missaoId: antigaId, numero: 5, nucleo: "ANGELINA", nome: "Dani", motivo: "viagem", desistiuPor: "X" } });
  await db.missao.update({ where: { id: antigaId }, data: { fichaOnlinePublicada: true } });

  const lista = await (await pedir(["missoes"])).json();
  assert.deepEqual(lista.missoes.find((m: { id: number }) => m.id === antigaId).fichasOnlineNoQuadrante, { total: 4, preenchidas: 2, semNucleo: 1 });
  assert.equal(lista.missoes.find((m: { id: number }) => m.id === missaoId).fichasOnlineNoQuadrante, null);

  const r = await pedir(["missoes", String(antigaId), "migracao"], { metodo: "POST" });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(
    j.fichas.map((f: { numero: number; nucleo: string | null; status: string; contraSenha: string; temSelfie: boolean }) => [f.numero, f.nucleo, f.status, f.contraSenha, f.temSelfie]),
    [[1, "ANGELINA", "DISPONIVEL", "ABCDEFGH", false], [2, "ANGELINA", "ENVIADA", "BBBBBBBB", true], [3, "FLORIANOPOLIS", "CONFIRMADA", "CCCCCCCC", false], [4, null, "DISPONIVEL", "DDDDDDDD", false]],
  );
  assert.equal(j.desistencias[0].nome, "Dani");
  assert.equal(j.fichaOnlineAberta, true);
  assert.equal((await db.missao.findUniqueOrThrow({ where: { id: antigaId } })).fichaOnlinePublicada, false); // fechou a ficha daqui
  const selfie = await pedir(["missoes", String(antigaId), "migracao", "selfies", "2"]);
  assert.equal(selfie.headers.get("content-type"), "image/jpeg");
  assert.equal((await selfie.arrayBuffer()).byteLength, 4);
  assert.equal((await pedir(["missoes", String(antigaId), "migracao", "selfies", "1"])).status, 404);

  const nums = numeros([[1, "ANGELINA", "DISPONIVEL"], [2, "ANGELINA", "PREENCHIDA"], [3, "FLORIANOPOLIS", "APROVADA"], [4, "ANGELINA", "DISPONIVEL"]]);
  assert.equal((await pedir(["missoes", String(antigaId), "numeros"], { corpo: nums })).status, 409); // sem "migrada"
  const s = await pedir(["missoes", String(antigaId), "numeros"], { corpo: { ...nums, migrada: true } });
  assert.equal(s.status, 200);
  assert.deepEqual((await s.json()).liberadas, []);
  const depois = await db.fichaOnline.findMany({ where: { missaoId: antigaId }, orderBy: { numero: "asc" }, include: { selfie: true } });
  assert.deepEqual(depois.map((f) => [f.numero, f.nucleo, f.status, f.contraSenha, f.nome, Boolean(f.selfie)]), [
    [1, "ANGELINA", "DISPONIVEL", "", null, false],
    [2, "ANGELINA", "ENVIADA", "", null, false],
    [3, null, "CONFIRMADA", "", "Bia", false],
    [4, "ANGELINA", "DISPONIVEL", "", null, false],
  ]);
  assert.equal((await db.missao.findUniqueOrThrow({ where: { id: antigaId } })).fichaOnlineNoApp, true);
  // já migrada: não exporta de novo
  assert.equal((await pedir(["missoes", String(antigaId), "migracao"], { metodo: "POST" })).status, 409);
  assert.equal((await pedir(["missoes", String(antigaId), "migracao", "selfies", "2"])).status, 409);
});

test("pagamento: comprovante do WhatsApp vai para o OneDrive e o conferido do núcleo deixa OK - PAGO", async () => {
  const arquivos = new Map<string, string>();
  let n = 0;
  const item = (nome: string) => ({ id: `i${++n}`, driveId: "d", name: nome, webUrl: `https://od/${nome}` });
  const od: import("./oneDrive").Arquivos = {
    garantirPasta: async (c) => ({ id: c.join("/"), driveId: "d" }),
    listar: async () => [],
    enviar: async (_p, nome) => { const i = item(nome); arquivos.set(i.id, nome); return i; },
    renomear: async (r, nome) => { arquivos.set(r.id, nome); return { ...item(nome), id: r.id }; },
    baixar: async () => Buffer.from(""),
    substituir: async (r) => ({ ...item("x"), id: r.id }),
    apagar: async (r) => { arquivos.delete(r.id); },
  };
  api.usarOneDriveDeTeste(od);
  const r0 = await pedir(["missoes", String(missaoId), "fichas", "40"], { corpo: ficha({ dados: { ...DADOS, nome: "Beto Pagante", cpf: "39053344705" } }) });
  assert.equal(r0.status, 200);
  const caminho = ["missoes", String(missaoId), "fichas", "40", "pagamento"];
  const neo = () => db.neocampista.findFirstOrThrow({ where: { missaoId, numero: 40 } });
  const pdf = Buffer.from("%PDF-1.4 teste").toString("base64");

  assert.equal((await pedir(["missoes", String(missaoId), "fichas", "41", "pagamento"], { corpo: { comprovante: null, conferido: null } })).status, 404);
  assert.equal((await pedir(caminho, { corpo: { comprovante: { id: 5, tipo: "text/html", arquivo: pdf } } })).status, 400);
  assert.equal((await pedir(caminho, { metodo: "GET" })).status, 405);

  // comprovante: PIX, arquivo no OneDrive; ainda pendente
  let r = await pedir(caminho, { corpo: { comprovante: { id: 5, tipo: "application/pdf", arquivo: pdf }, conferido: null } });
  assert.deepEqual(await r.json(), { ok: true, pago: false });
  let f = await neo();
  assert.equal(f.pagamento, "PIX");
  assert.equal(f.comprovanteApp, 5);
  assert.equal(f.comprovanteNome, "040 - Beto Pagante - PIX.pdf");
  assert.equal(f.situacao, "PENDENTE");
  // o mesmo de novo: não reenvia
  await pedir(caminho, { corpo: { comprovante: { id: 5, tipo: "application/pdf", arquivo: pdf }, conferido: null } });
  assert.equal(arquivos.size, 1);

  // núcleo conferiu: OK - PAGO, e a sincronização dos números diz que está paga
  r = await pedir(caminho, { corpo: { comprovante: { id: 5, tipo: "application/pdf", arquivo: pdf }, conferido: { em: "2026-12-22T12:00:00Z", por: "Ana (núcleo)" } } });
  assert.deepEqual(await r.json(), { ok: true, pago: true });
  f = await neo();
  assert.equal(f.situacao, "OK");
  assert.equal(f.pagamentoConferidoAppPor, "Ana (núcleo)");
  const s = await (await pedir(["missoes", String(missaoId), "numeros"], { corpo: numeros([[40, "ANGELINA", "APROVADA"]]) })).json();
  assert.deepEqual(s.pagas, [40]);

  // desfez e tirou o comprovante: volta pendente, sem comprovante
  r = await pedir(caminho, { corpo: { comprovante: null, conferido: null } });
  assert.deepEqual(await r.json(), { ok: true, pago: false });
  f = await neo();
  assert.equal(f.situacao, "PENDENTE");
  assert.equal(f.comprovanteItemId, null);
  assert.equal(f.comprovanteApp, null);
  assert.equal(arquivos.size, 0);

  // conferido sem comprovante (PIX): a regra do PIX segura em PENDENTE
  r = await pedir(caminho, { corpo: { comprovante: null, conferido: { em: "2026-12-22T12:00:00Z", por: "Ana" } } });
  assert.deepEqual(await r.json(), { ok: true, pago: false });
  api.usarOneDriveDeTeste(null);
});

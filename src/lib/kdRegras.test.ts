import { test } from "node:test";
import assert from "node:assert/strict";
import { acharServo, assinarPasse, lerPasse, mensagemErroEnvio, montarEnvio, nomeConfere, partesDoTitulo } from "./kdRegras";
import { postarNaGovernanca, urlApiCadezao } from "./cadezaoEnvio";

test("nomeConfere: igual sem acento, ou primeiro nome + palavras presentes; nome só não basta", () => {
  assert.ok(nomeConfere("JOAO DA SILVA", "João da Silva"));
  assert.ok(nomeConfere("Maria Souza", "Maria Aparecida de Souza"));
  assert.ok(!nomeConfere("Maria", "Maria Aparecida de Souza"));
  assert.ok(!nomeConfere("Ana Souza", "Maria Aparecida de Souza"));
  assert.ok(!nomeConfere("Maria Lima", "Maria Aparecida de Souza"));
});

test("acharServo: nome + 4 últimos dígitos do celular; ambíguo ou errado não acha", () => {
  const servos = [
    { id: 1, nome: "Maria Aparecida de Souza", celular: "(48) 99123-4567", setor: "COZINHA" },
    { id: 2, nome: "Maria Souza", celular: "48988884567", setor: "TEATRO" },
    { id: 3, nome: "Pedro Lima", celular: null, setor: "LÍDERES" },
  ];
  assert.equal(acharServo(servos, "Maria Aparecida Souza", "4567")?.id, 1);
  assert.equal(acharServo(servos, "Maria Souza", "4567"), null); // duas Marias Souza com o mesmo final: não escolhe
  assert.equal(acharServo(servos, "Maria Aparecida de Souza", "0000"), null);
  assert.equal(acharServo(servos, "Pedro Lima", "1234"), null); // sem celular cadastrado
  assert.equal(acharServo(servos, "Maria Aparecida de Souza", "45"), null);
});

test("passe: assinado, da missão certa e com validade", () => {
  const p = assinarPasse(7, 42, "segredo", 1_000_000);
  assert.equal(lerPasse(p, 7, "segredo", 1_000_000), 42);
  assert.equal(lerPasse(p, 8, "segredo", 1_000_000), null);
  assert.equal(lerPasse(p, 7, "outro", 1_000_000), null);
  assert.equal(lerPasse(p.replace(".42.", ".43."), 7, "segredo", 1_000_000), null);
  assert.equal(lerPasse(p, 7, "segredo", 1_000_000 + 3 * 3600_000), null);
});

test("partesDoTitulo: tema antes do travessão", () => {
  assert.deepEqual(partesDoTitulo("1. Preparação espiritual — Como você se preparou?"), { tema: "1. Preparação espiritual", texto: "Como você se preparou?" });
  assert.deepEqual(partesDoTitulo("Sem tema"), { tema: null, texto: "Sem tema" });
});

test("montarEnvio: um por servo, respostas com o título da pergunta", () => {
  const e = montarEnvio({
    servoId: 42, missaoNome: "25º Carnaval", setor: "COZINHA", servoNome: "Ana Souza", servoCelular: "48999990000",
    criadaEm: new Date("2026-12-29T12:00:00Z"),
    respostas: [
      { perguntaId: 1, titulo: "1. Preparação — Como?", tipo: "TEXTO_LONGO", valor: "Rezei" },
      { perguntaId: 2, titulo: "Várias", tipo: "ESCOLHA_VARIAS", valor: ["A", "B"] },
    ],
  });
  assert.equal(e.origemId, "servo-42");
  assert.equal(e.respondidaEm, "2026-12-29T12:00:00.000Z");
  assert.deepEqual(e.respostas, [{ pergunta: "1. Preparação — Como?", resposta: "Rezei" }, { pergunta: "Várias", resposta: "A, B" }]);
});

test("postarNaGovernanca: URL, token e mensagens de erro", async () => {
  assert.equal(urlApiCadezao("https://gov.exemplo.org/"), "https://gov.exemplo.org/api/cadezao");
  let pedido: { url: string; auth: string | null } | null = null;
  const f = (async (url: string, init: RequestInit) => {
    pedido = { url, auth: new Headers(init.headers).get("authorization") };
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.deepEqual(await postarNaGovernanca({ a: 1 }, { url: "https://gov.x", token: "t".repeat(40), f }), { ok: true });
  assert.deepEqual(pedido, { url: "https://gov.x/api/cadezao", auth: `Bearer ${"t".repeat(40)}` });
  const f401 = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
  const r = await postarNaGovernanca({}, { url: "https://gov.x", token: "t", f: f401 });
  assert.ok(!r.ok && r.status === 401 && /token/.test(r.erro));
  const fora = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
  const r2 = await postarNaGovernanca({}, { url: "https://gov.x", token: "t", f: fora });
  assert.ok(!r2.ok && r2.status === undefined && /Sem conexão/.test(r2.erro));
  assert.equal(mensagemErroEnvio(400, JSON.stringify({ erro: "respostas inválidas." })), "A Governança respondeu 400: respostas inválidas.");
  assert.deepEqual(await postarNaGovernanca({}, { url: "", token: "" }), { ok: false, erro: "A Governança não está configurada (Configurações › Cadezão)." });
});

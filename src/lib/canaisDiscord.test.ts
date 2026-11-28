import { test } from "node:test";
import assert from "node:assert/strict";
import { CANAIS, destinoDoCanal, webhookDoCanal } from "./canaisDiscord";
import { alertar, mensagemAlerta } from "./notificacoes";

const E = "https://discord.com/api/webhooks/1/erros";
const O = "https://discord.com/api/webhooks/2/operacao";
const C = "https://discord.com/api/webhooks/3/cerco";

test("cinco canais, cada um com sua variável no .env", () => {
  assert.deepEqual(CANAIS.map((c) => c.id), ["erros", "liberacao", "cerco", "quadrante", "operacao"]);
  assert.equal(new Set(CANAIS.map((c) => c.env)).size, 5);
  assert.equal(CANAIS[0].env, "DISCORD_WEBHOOK_URL"); // o canal de erros já existia com este nome
});

test("tipo sem canal próprio vai para Backup e operação; sem ele, para Erros", () => {
  const env = { DISCORD_WEBHOOK_URL: E, DISCORD_WEBHOOK_OPERACAO: O, DISCORD_WEBHOOK_CERCO: C };
  assert.equal(webhookDoCanal("cerco", env), C);
  assert.equal(webhookDoCanal("liberacao", env), O);
  assert.equal(destinoDoCanal("liberacao", env), "operacao");
  assert.equal(webhookDoCanal("quadrante", { DISCORD_WEBHOOK_URL: E }), E);
  assert.equal(webhookDoCanal("erros", { DISCORD_WEBHOOK_OPERACAO: O }), O);
  assert.equal(webhookDoCanal("cerco", {}), null);
  assert.equal(destinoDoCanal("cerco", {}), null);
});

test("mensagem do alerta: cor do canal, campos e sem menções", () => {
  const m = mensagemAlerta("liberacao", "Liberação de servo pendente: Ana @everyone", "texto", [{ name: "Código de liberação", value: "**123456**" }]);
  assert.deepEqual(m.allowed_mentions, { parse: [] });
  assert.equal(m.embeds[0].color, CANAIS[1].cor);
  assert.equal(m.embeds[0].fields[0].value, "**123456**");
  const longo = mensagemAlerta("cerco", "x".repeat(400), "");
  assert.equal(longo.embeds[0].title.length, 256);
  assert.equal(longo.embeds[0].description, undefined);
});

test("alertar manda para o webhook do canal e nunca lança erro", async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    urls.push(url);
    if (url.includes("falha")) throw new Error("sem rede");
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  try {
    process.env.DISCORD_WEBHOOK_CERCO = C;
    await alertar("cerco", "Cerco de Jericó: Ana escolheu 9h", "");
    process.env.DISCORD_WEBHOOK_CERCO = "https://discord.com/api/webhooks/9/falha";
    await alertar("cerco", "Cerco de Jericó: Bia escolheu 10h", "");
    delete process.env.DISCORD_WEBHOOK_CERCO;
    await alertar("cerco", "nada configurado", "");
    assert.deepEqual(urls, [C, "https://discord.com/api/webhooks/9/falha"]);
  } finally {
    globalThis.fetch = original;
    delete process.env.DISCORD_WEBHOOK_CERCO;
  }
});

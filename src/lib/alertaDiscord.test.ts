import { test } from "node:test";
import assert from "node:assert/strict";
import {
  avisarDiscord,
  decidirEnvio,
  mensagemDiscord,
  resumoDeErro,
  resumoDoEvento,
  resumoValido,
  validarWebhookDiscord,
  webhookMascarado,
  zerarControleDiscord,
} from "./alertaDiscord";

const evento = {
  event_id: "abc123def",
  environment: "production",
  request: { url: "https://quadrante.exemplo.org/fichas/12?cpf=123" },
  exception: {
    values: [
      {
        type: "TypeError",
        value: "Cannot read properties of null (reading 'nome')",
        stacktrace: {
          frames: [
            { filename: "node_modules/react/x.js", function: "render", lineno: 1, in_app: false },
            { filename: "/srv/quadrante/.next/server/app/fichas/page.js", function: "FichaPage", lineno: 42, in_app: true },
          ],
        },
      },
    ],
  },
};

test("resumo do evento do Sentry: título, página sem domínio nem query, pilha do app", () => {
  const r = resumoDoEvento(evento);
  assert.equal(r.titulo, "TypeError: Cannot read properties of null (reading 'nome')");
  assert.equal(r.local, "/fichas/12");
  assert.deepEqual(r.pilha, ["FichaPage (.next/server/app/fichas/page.js:42)"]);
  assert.equal(r.eventId, "abc123def");
});

test("evento só com mensagem e sem URL usa a transação", () => {
  const r = resumoDoEvento({ message: "algo falhou", transaction: "GET /api/backup" });
  assert.equal(r.titulo, "algo falhou");
  assert.equal(r.local, "GET /api/backup");
  assert.deepEqual(r.pilha, []);
});

test("resumo de um Error solto", () => {
  const e = new Error("sem conexão");
  const r = resumoDeErro(e, "/tribos?x=1");
  assert.equal(r.titulo, "Error: sem conexão");
  assert.equal(r.local, "/tribos");
  assert.ok(r.pilha.length > 0);
});

test("resumo vindo do navegador é conferido e cortado", () => {
  assert.equal(resumoValido(null), null);
  assert.equal(resumoValido({ titulo: "  " }), null);
  const r = resumoValido({ titulo: "x".repeat(1000), pilha: ["a", 3, "b"], eventId: "<script>", local: "/cerco/s23" })!;
  assert.equal(r.titulo.length, 240);
  assert.deepEqual(r.pilha, ["a", "b"]);
  assert.equal(r.eventId, null);
  assert.equal(r.local, "/cerco/s23");
});

test("mensagem do Discord não notifica ninguém e não deixa o texto quebrar o bloco de código", () => {
  const m = mensagemDiscord(
    { titulo: "Erro @everyone", detalhe: null, local: "/a", pilha: ["f ```x``` (a.js:1)"], eventId: "e1", ambiente: "production" },
    "navegador",
    3,
    "quadrante.exemplo.org",
  );
  assert.deepEqual(m.allowed_mentions, { parse: [] });
  const embed = m.embeds[0];
  assert.ok(!embed.description!.slice(4, -4).includes("```"));
  const nomes = embed.fields.map((f) => f.name);
  assert.deepEqual(nomes, ["Onde", "Página", "Sistema", "ID no Sentry", "Repetições"]);
  assert.equal(embed.fields[0].value, "Navegador de um usuário");
  assert.match(embed.fields[4].value, /\+3/);
});

test("webhook do Discord: aceita o link certo e recusa outros", () => {
  assert.deepEqual(validarWebhookDiscord(" https://discord.com/api/webhooks/123/abc-DEF_9/ "), { url: "https://discord.com/api/webhooks/123/abc-DEF_9" });
  assert.ok("url" in validarWebhookDiscord("https://discordapp.com/api/webhooks/1/x"));
  assert.ok("erro" in validarWebhookDiscord(""));
  assert.ok("erro" in validarWebhookDiscord("http://discord.com/api/webhooks/1/x"));
  assert.ok("erro" in validarWebhookDiscord("https://discord.com.mal.com/api/webhooks/1/x"));
  assert.ok("erro" in validarWebhookDiscord("https://discord.com/channels/1/2"));
  assert.equal(webhookMascarado("https://discord.com/api/webhooks/123/segredo"), "discord.com/api/webhooks/123/••••");
  assert.equal(webhookMascarado(undefined), null);
});

test("o mesmo erro vai uma vez a cada 10 minutos e conta as repetições", () => {
  zerarControleDiscord();
  const t0 = 1_000_000_000;
  assert.deepEqual(decidirEnvio("a", t0), { enviar: true, repeticoes: 0 });
  assert.equal(decidirEnvio("a", t0 + 1000).enviar, false);
  assert.equal(decidirEnvio("a", t0 + 2000).enviar, false);
  assert.equal(decidirEnvio("b", t0 + 3000).enviar, true); // outro erro passa
  assert.deepEqual(decidirEnvio("a", t0 + 10 * 60 * 1000 + 1), { enviar: true, repeticoes: 2 });
});

test("no máximo 30 alertas por hora", () => {
  zerarControleDiscord();
  const t0 = 2_000_000_000;
  let enviados = 0;
  for (let i = 0; i < 40; i++) if (decidirEnvio(`erro-${i}`, t0 + i).enviar) enviados++;
  assert.equal(enviados, 30);
  assert.equal(decidirEnvio("depois", t0 + 61 * 60 * 1000).enviar, true);
});

test("avisarDiscord só envia com webhook configurado e manda o JSON ao Discord", async () => {
  zerarControleDiscord();
  const original = globalThis.fetch;
  const chamadas: { url: string; corpo: { embeds: { title: string }[] } }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    chamadas.push({ url, corpo: JSON.parse(String(init.body)) });
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  try {
    delete process.env.DISCORD_WEBHOOK_URL;
    avisarDiscord(resumoDoEvento(evento), "servidor");
    assert.equal(chamadas.length, 0);
    process.env.DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1/tok";
    avisarDiscord(resumoDoEvento(evento), "servidor");
    avisarDiscord(resumoDoEvento(evento), "servidor"); // repetido: segurado
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(chamadas.length, 1);
    assert.equal(chamadas[0].url, "https://discord.com/api/webhooks/1/tok");
    assert.match(chamadas[0].corpo.embeds[0].title, /^Erro: TypeError/);
  } finally {
    globalThis.fetch = original;
    delete process.env.DISCORD_WEBHOOK_URL;
  }
});

test("mensagem de várias linhas: título com a primeira linha, o resto vai para o detalhe", () => {
  const r = resumoDoEvento({
    exception: { values: [{ type: "PrismaClientValidationError", value: "\nInvalid `prisma.pessoa.findUnique()` invocation:\n\n{ where: { id: NaN } }" }] },
  });
  assert.equal(r.titulo, "PrismaClientValidationError: Invalid `prisma.pessoa.findUnique()` invocation:");
  assert.equal(r.detalhe, "{ where: { id: NaN } }");
  const m = mensagemDiscord(r, "servidor", 0);
  assert.match(m.embeds[0].description!, /id: NaN/);
});

test("pilha do navegador sem o endereço do site", () => {
  const r = resumoDoEvento({
    exception: { values: [{ type: "TypeError", value: "x", stacktrace: { frames: [{ filename: "https://q.exemplo.org/_next/static/chunks/a.js", function: "f", lineno: 3 }] } }] },
  });
  assert.deepEqual(r.pilha, ["f (_next/static/chunks/a.js:3)"]);
});

test("o mesmo erro chegando pelo Sentry e pelo caminho direto vai uma vez só", async () => {
  zerarControleDiscord();
  const original = globalThis.fetch;
  let n = 0;
  globalThis.fetch = (async () => {
    n++;
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  try {
    process.env.DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1/tok";
    avisarDiscord(resumoDeErro(new Error("falhou"), "/pessoas/abc"), "servidor");
    avisarDiscord({ ...resumoDeErro(new Error("falhou"), null), local: "GET /pessoas/[id]", eventId: "e1" }, "servidor");
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(n, 1);
  } finally {
    globalThis.fetch = original;
    delete process.env.DISCORD_WEBHOOK_URL;
  }
});

test("erro de página aberta antes de uma atualização (ação não encontrada) não vai para o Discord", async () => {
  const { ehErroDeVersaoAntiga } = await import("./alertaDiscord");
  assert.equal(ehErroDeVersaoAntiga('UnrecognizedActionError: Server Action "40e07a" was not found on the server.'), true);
  assert.equal(ehErroDeVersaoAntiga('Error: Server Action "abc" was not found on the server.'), true);
  assert.equal(ehErroDeVersaoAntiga("TypeError: x is not a function"), false);
  zerarControleDiscord();
  const original = globalThis.fetch;
  let n = 0;
  globalThis.fetch = (async () => {
    n++;
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  try {
    process.env.DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1/tok";
    avisarDiscord({ titulo: 'UnrecognizedActionError: Server Action "40e07a" was not found on the server.', detalhe: null, local: "/formacao", pilha: [], eventId: null, ambiente: null }, "navegador");
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(n, 0);
  } finally {
    globalThis.fetch = original;
    delete process.env.DISCORD_WEBHOOK_URL;
  }
});

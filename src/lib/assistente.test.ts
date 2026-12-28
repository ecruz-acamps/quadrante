import { test } from "node:test";
import assert from "node:assert/strict";
import { esquemaParaIA, resultadoParaIA, validarConsulta } from "./assistenteSql";
import { mensagemErroGemini, perguntar } from "./assistenteGemini";

test("validarConsulta: só uma leitura, sem tabelas de contas/tokens/imagens", () => {
  for (const ok of ["SELECT COUNT(*) FROM Pessoa", "with x as (select 1) select * from x;", "SELECT replace(celular,'-','') FROM Pessoa", "SELECT 'update; drop' AS texto"]) {
    assert.ok("sql" in validarConsulta(ok), ok);
  }
  const ruins: [string, RegExp][] = [
    ["UPDATE Pessoa SET nome='x'", /leitura/],
    ["SELECT 1; DELETE FROM Pessoa", /uma consulta/],
    ["SELECT * FROM Usuario", /Usuario/],
    ['SELECT senha FROM "Usuario"', /Usuario/],
    ["SELECT refreshToken FROM IntegracaoOneDrive", /IntegracaoOneDrive/],
    ["SELECT * FROM sqlite_master", /internas/],
    ["SELECT contraSenha FROM FichaOnline", /contraSenha/],
    ["WITH x AS (SELECT 1) DELETE FROM Pessoa", /DELETE/],
    ["SELECT * FROM Pessoa -- \n; ATTACH 'x' AS y", /uma consulta/],
    ["", /vazia/],
  ];
  for (const [sql, erro] of ruins) {
    const r = validarConsulta(sql);
    assert.ok("erro" in r && erro.test(r.erro), `${sql} -> ${JSON.stringify(r)}`);
  }
});

test("esquemaParaIA: tira os modelos bloqueados, as relações com eles e a contraSenha", () => {
  const schema = `generator client {\n  provider = "prisma-client-js"\n}\n\nmodel Usuario {\n  id Int @id\n  senha String?\n}\n\nmodel Missao {\n  id Int @id\n  nome String // edição\n  usuarios UsuarioMissao[]\n}\n\nmodel FichaOnline {\n  id Int @id\n  contraSenha String\n  nome String\n}\n`;
  const e = esquemaParaIA(schema);
  assert.ok(!/Usuario|senha|contraSenha|generator/.test(e), e);
  assert.match(e, /model Missao \{\n  id Int @id\n  nome String \/\/ edição\n\}/);
  assert.match(e, /model FichaOnline/);
});

test("resultadoParaIA corta linhas e avisa", () => {
  const r = resultadoParaIA({ colunas: ["n"], linhas: Array.from({ length: 150 }, (_, i) => [i]), total: 150, truncado: false }, 100);
  assert.equal(r.linhas.length, 100);
  assert.match(String(r.observacao), /100/);
});

const resposta = (parts: unknown[]) => new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts } }] }), { status: 200 });

test("perguntar: roda as consultas pedidas e devolve o texto; sem faturamento as linhas não vão para o Gemini", async () => {
  const corpos: { contents: { parts: Record<string, unknown>[] }[] }[] = [];
  const respostas = [
    resposta([{ functionCall: { name: "consultar_banco", args: { sql: "SELECT COUNT(*) AS n FROM Pessoa", objetivo: "contar" } }, thoughtSignature: "abc" }]),
    resposta([{ text: "Pensando", thought: true }, { text: "São 3 pessoas." }]),
  ];
  const f = (async (_url: string, init: RequestInit) => {
    corpos.push(JSON.parse(String(init.body)));
    return respostas.shift()!;
  }) as unknown as typeof fetch;
  const executadas: string[] = [];
  const r = await perguntar({
    pergunta: "Quantas pessoas?", historico: [], chave: "k", modelo: "m", enviarDados: false, esquema: "", hoje: "2026-12-28", f,
    executar: async (sql) => { executadas.push(sql); return { colunas: ["n"], linhas: [[3]], total: 1, truncado: false }; },
  });
  assert.deepEqual(r, { resposta: "São 3 pessoas.", consultas: [{ sql: "SELECT COUNT(*) AS n FROM Pessoa", objetivo: "contar", resultado: { colunas: ["n"], linhas: [[3]], total: 1, truncado: false } }] });
  assert.deepEqual(executadas, ["SELECT COUNT(*) AS n FROM Pessoa"]);
  const segunda = corpos[1].contents;
  assert.equal(segunda[1].parts[0].thoughtSignature, "abc"); // devolve a parte do modelo como veio
  const fr = segunda[2].parts[0].functionResponse as { response: Record<string, unknown> };
  assert.equal(fr.response.total_de_linhas, 1);
  assert.ok(!("linhas" in fr.response), "linhas não podem ir para o Gemini sem faturamento");
});

test("perguntar: consulta proibida não roda e o erro volta para o Gemini; com faturamento as linhas vão", async () => {
  const corpos: { contents: { parts: Record<string, unknown>[] }[] }[] = [];
  const respostas = [
    resposta([{ functionCall: { name: "consultar_banco", args: { sql: "DELETE FROM Pessoa", objetivo: "x" } } }, { functionCall: { name: "consultar_banco", args: { sql: "SELECT nome FROM Pessoa", objetivo: "nomes" } } }]),
    resposta([{ text: "Ana." }]),
  ];
  const f = (async (_u: string, init: RequestInit) => {
    corpos.push(JSON.parse(String(init.body)));
    return respostas.shift()!;
  }) as unknown as typeof fetch;
  let rodou = 0;
  const r = await perguntar({
    pergunta: "?", historico: [{ pergunta: "a", resposta: "b" }], chave: "k", modelo: "m", enviarDados: true, esquema: "", hoje: "x", f,
    executar: async () => { rodou++; return { colunas: ["nome"], linhas: [["Ana"]], total: 1, truncado: false }; },
  });
  assert.equal(rodou, 1);
  assert.ok("resposta" in r && r.consultas[0].erro && !r.consultas[0].resultado);
  const partes = corpos[1].contents[4].parts.map((p) => (p.functionResponse as { response: Record<string, unknown> }).response);
  assert.match(String(partes[0].erro), /leitura/);
  assert.deepEqual(partes[1].linhas, [["Ana"]]);
  assert.equal(corpos[0].contents[0].parts[0].text, "a"); // histórico vai como contexto
});

test("mensagens de erro do Gemini em português", () => {
  assert.match(mensagemErroGemini(429, "{}"), /limite/);
  assert.match(mensagemErroGemini(400, JSON.stringify({ error: { message: "API key not valid" } })), /chave/);
  assert.match(mensagemErroGemini(404, "{}"), /Modelo/);
});

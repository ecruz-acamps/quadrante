import { test } from "node:test";
import assert from "node:assert/strict";
import { avaliacaoVazia, corDaTribo, lerAvaliacao, lerSetores, resumoAvaliacao } from "./cadeLideres";

test("lerAvaliacao: aceita só as opções; pós-encontros de 0 a 5", () => {
  assert.deepEqual(lerAvaliacao({ posEncontros: "3", comunidade: "SIM", setores: ["Cozinha", "Inventado", "Líder"], observacao: "  ok  " }), {
    posEncontros: 3, comunidade: "SIM", setores: ["Líder", "Cozinha"], observacao: "ok",
  });
  assert.equal(lerAvaliacao({ posEncontros: "6" }).posEncontros, null);
  assert.equal(lerAvaliacao({ posEncontros: "-1" }).posEncontros, null);
  assert.equal(lerAvaliacao({ posEncontros: "0" }).posEncontros, 0);
  assert.equal(lerAvaliacao({ comunidade: "TALVEZ" }).comunidade, null);
  assert.equal(lerAvaliacao({ observacao: "x".repeat(400) }).observacao?.length, 300);
  assert.ok(avaliacaoVazia(lerAvaliacao({})));
  assert.ok(!avaliacaoVazia(lerAvaliacao({ posEncontros: "0" })));
});

test("lerSetores, corDaTribo e resumo", () => {
  assert.deepEqual(lerSetores('["Cozinha",1]'), ["Cozinha"]);
  assert.deepEqual(lerSetores("lixo"), []);
  assert.equal(corDaTribo("TRIBO ROXA"), "Roxa");
  assert.equal(corDaTribo("TRIBO VERDE ÁGUA"), "Verde Água");
  assert.equal(resumoAvaliacao({ posEncontros: 4, comunidade: "NAO_SEI", setores: ["Música"] }), "4/5 pós-encontros · comunidade: Não sei · Música");
  assert.equal(resumoAvaliacao({ posEncontros: null, comunidade: null, setores: [] }), "");
});

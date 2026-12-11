import { test } from "node:test";
import assert from "node:assert/strict";
import { serviu, situacaoParticipacao } from "./serviu";

const enc = { encerradaEm: new Date("2026-01-10") };
const aberta = { encerradaEm: null };

test("serviu: só ATIVO em missão encerrada", () => {
  assert.equal(serviu({ status: "ATIVO", missao: enc }), true);
  assert.equal(serviu({ status: "ATIVO", missao: aberta }), false);
  assert.equal(serviu({ status: "RECUSOU", missao: enc }), false);
  assert.equal(serviu({ status: "DESISTIU", missao: enc }), false);
});

test("situação da participação", () => {
  assert.equal(situacaoParticipacao({ status: "ATIVO", missao: enc }), "SERVIU");
  assert.equal(situacaoParticipacao({ status: "ATIVO", missao: aberta }), "EM_ANDAMENTO");
  assert.equal(situacaoParticipacao({ status: "RECUSOU", missao: enc }), "RECUSOU");
  assert.equal(situacaoParticipacao({ status: "DESISTIU", missao: aberta }), "DESISTIU");
});

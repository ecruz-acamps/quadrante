import { test } from "node:test";
import assert from "node:assert/strict";
import { ehPrimeiroServir, recomendarEvangelizacao } from "./primeiroServir";

test("primeiro servir: só conta ATIVO em outra missão", () => {
  assert.equal(ehPrimeiroServir([], 5), true);
  assert.equal(ehPrimeiroServir([{ missaoId: 5, status: "ATIVO" }], 5), true);
  assert.equal(ehPrimeiroServir([{ missaoId: 3, status: "RECUSOU" }, { missaoId: 4, status: "DESISTIU" }], 5), true);
  assert.equal(ehPrimeiroServir([{ missaoId: 3, status: "ATIVO" }], 5), false);
});

test("recomenda Evangelização para quem é primeiro servir em outro setor", () => {
  assert.equal(recomendarEvangelizacao(true, "COZINHA"), true);
  assert.equal(recomendarEvangelizacao(true, "EVANGELIZAÇÃO"), false);
  assert.equal(recomendarEvangelizacao(true, ""), false);
  assert.equal(recomendarEvangelizacao(false, "COZINHA"), false);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { setorPermiteNovoServo } from "./novoServo";

test("Novo servo: só padres (DIRETOR ESPIRITUAL) e pregador (CONDUÇÃO/PREGADOR)", () => {
  assert.equal(setorPermiteNovoServo("DIRETOR ESPIRITUAL"), true);
  assert.equal(setorPermiteNovoServo("CONDUÇÃO/PREGADOR"), true);
  assert.equal(setorPermiteNovoServo(" conducao/pregador "), true);
  assert.equal(setorPermiteNovoServo("COZINHA"), false);
  assert.equal(setorPermiteNovoServo("COORDENADORES DA MISSÃO"), false);
  assert.equal(setorPermiteNovoServo(""), false);
  assert.equal(setorPermiteNovoServo(null), false);
});

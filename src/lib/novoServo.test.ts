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

test("pessoa do Novo servo só fica em setor de padre/pregador (SUPER libera)", async () => {
  const { podeEstarNoSetor } = await import("./novoServo");
  const padre = { somentePadrePregador: true };
  const comum = { somentePadrePregador: false };
  assert.equal(podeEstarNoSetor(padre, "DIRETOR ESPIRITUAL", "ADMIN"), true);
  assert.equal(podeEstarNoSetor(padre, "CONDUÇÃO/PREGADOR", "SERVO_SECRETARIA"), true);
  assert.equal(podeEstarNoSetor(padre, "COZINHA", "ADMIN"), false);
  assert.equal(podeEstarNoSetor(padre, "COZINHA", "SERVO_SECRETARIA"), false);
  assert.equal(podeEstarNoSetor(padre, "COZINHA", "SUPER"), true);
  assert.equal(podeEstarNoSetor(comum, "COZINHA", "ADMIN"), true);
});

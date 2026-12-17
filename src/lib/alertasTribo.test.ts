import { test } from "node:test";
import assert from "node:assert/strict";
import { conflitosNasTribos, lerAlvoAlerta, tribosProibidasPorLideres } from "./alertasTribo";

test("lerAlvoAlerta: ficha ou líder; número sozinho continua sendo ficha", () => {
  assert.deepEqual(lerAlvoAlerta("ficha:12"), { tipo: "ficha", id: 12 });
  assert.deepEqual(lerAlvoAlerta("lider:7"), { tipo: "lider", id: 7 });
  assert.deepEqual(lerAlvoAlerta("43"), { tipo: "ficha", id: 43 });
  assert.equal(lerAlvoAlerta("lider:0"), null);
  assert.equal(lerAlvoAlerta("servo:7"), null);
  assert.equal(lerAlvoAlerta(""), null);
});

test("tribosProibidasPorLideres: só as tribos lideradas por quem conhece a ficha", () => {
  const lideres = [
    { triboId: 1, servoId: 10 },
    { triboId: 1, servoId: 11 },
    { triboId: 2, servoId: 20 },
    { triboId: 3, servoId: 30 },
  ];
  assert.deepEqual([...tribosProibidasPorLideres([11, 30], lideres)].sort(), [1, 3]);
  assert.deepEqual([...tribosProibidasPorLideres([], lideres)], []);
  assert.deepEqual([...tribosProibidasPorLideres([99], lideres)], []);
});

test("conflitosNasTribos: duas fichas com alerta na mesma tribo aparecem as duas, com o motivo", () => {
  const fichas = [
    { id: 1, numero: 12, nome: "Ana", triboId: 10 },
    { id: 2, numero: 40, nome: "Bia", triboId: 10 },
    { id: 3, numero: 7, nome: "Caio", triboId: 11 },
  ];
  const c = conflitosNasTribos(fichas, [], [{ origemId: 1, alvoId: 2 }, { origemId: 1, alvoId: 3 }], []);
  assert.deepEqual(c.get(1), ["parente/amigo de #40 Bia"]);
  assert.deepEqual(c.get(2), ["parente/amigo de #12 Ana"]);
  assert.equal(c.has(3), false); // alerta com quem está em outra tribo não é conflito
});

test("conflitosNasTribos: ficha sem tribo nunca conflita", () => {
  const fichas = [
    { id: 1, numero: 1, nome: "A", triboId: null },
    { id: 2, numero: 2, nome: "B", triboId: null },
  ];
  assert.equal(conflitosNasTribos(fichas, [{ triboId: 10, servoId: 5, nome: "Líder" }], [{ origemId: 1, alvoId: 2 }], [{ fichaId: 1, servoId: 5 }]).size, 0);
});

test("conflitosNasTribos: líder que conhece a ficha só conflita na tribo que ele lidera", () => {
  const fichas = [
    { id: 1, numero: 1, nome: "A", triboId: 10 },
    { id: 2, numero: 2, nome: "B", triboId: 11 },
  ];
  const lideres = [{ triboId: 10, servoId: 5, nome: "Pedro" }];
  const c = conflitosNasTribos(fichas, lideres, [], [{ fichaId: 1, servoId: 5 }, { fichaId: 2, servoId: 5 }]);
  assert.deepEqual(c.get(1), ["o líder Pedro conhece"]);
  assert.equal(c.has(2), false);
});

test("conflitosNasTribos: alerta repetido nos dois sentidos não duplica o motivo", () => {
  const fichas = [
    { id: 1, numero: 1, nome: "A", triboId: 10 },
    { id: 2, numero: 2, nome: "B", triboId: 10 },
  ];
  const c = conflitosNasTribos(fichas, [], [{ origemId: 1, alvoId: 2 }, { origemId: 2, alvoId: 1 }], []);
  assert.deepEqual(c.get(1), ["parente/amigo de #2 B"]);
});

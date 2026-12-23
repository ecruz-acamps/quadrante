import { test } from "node:test";
import assert from "node:assert/strict";
import { NUCLEO_PEQUENO_ATE, mesmoNucleoPequenoNasTribos, nucleosPequenos, temMesmoNucleoPequeno } from "./nucleosPequenos";

const fichas = (nucleo: string, qtd: number) => Array.from({ length: qtd }, () => ({ nucleo }));

test("núcleo pequeno é o que tem até 8 fichas na missão (uma por tribo)", () => {
  assert.equal(NUCLEO_PEQUENO_ATE, 8);
  const p = nucleosPequenos([...fichas("ANGELINA", 8), ...fichas("FLORIANOPOLIS", 9), ...fichas("LEOBERTO LEAL", 1), { nucleo: null }, { nucleo: "  " }]);
  assert.deepEqual([...p], [["ANGELINA", 8], ["LEOBERTO LEAL", 1]]);
});

test("avisa só quem divide a tribo com alguém do mesmo núcleo pequeno", () => {
  const pequenos = new Map([["ANGELINA", 3]]);
  const f = (id: number, nucleo: string, triboId: number | null) => ({ id, numero: id, nome: `F${id}`, nucleo, triboId });
  const avisos = mesmoNucleoPequenoNasTribos(
    [f(1, "ANGELINA", 10), f(2, "ANGELINA", 10), f(3, "ANGELINA", 20), f(4, "FLORIANOPOLIS", 10), f(5, "FLORIANOPOLIS", 10), f(6, "ANGELINA", null)],
    pequenos,
  );
  assert.deepEqual([...avisos.keys()].sort(), [1, 2]);
  assert.equal(avisos.get(1), "mesmo núcleo pequeno (ANGELINA, 3 fichas) que #2 F2");
});

test("temMesmoNucleoPequeno: só para núcleo pequeno", () => {
  const pequenos = new Map([["ANGELINA", 2]]);
  assert.equal(temMesmoNucleoPequeno("ANGELINA", ["FLORIANOPOLIS", "ANGELINA"], pequenos), true);
  assert.equal(temMesmoNucleoPequeno("ANGELINA", ["FLORIANOPOLIS"], pequenos), false);
  assert.equal(temMesmoNucleoPequeno("FLORIANOPOLIS", ["FLORIANOPOLIS"], pequenos), false);
});

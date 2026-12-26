import { test } from "node:test";
import assert from "node:assert/strict";
import { lerSexo, separarPorSexo } from "./fichasPorSexo";

test("lerSexo aceita só MASCULINO e FEMININO", () => {
  assert.equal(lerSexo("MASCULINO"), "MASCULINO");
  assert.equal(lerSexo("FEMININO"), "FEMININO");
  for (const v of [undefined, "", "masculino", "X"]) assert.equal(lerSexo(v), null);
});

test("separarPorSexo: grupos em ordem alfabética (acento e caixa não atrapalham)", () => {
  const f = (nome: string, sexo: string | null) => ({ nome, sexo });
  const r = separarPorSexo([f("Zeca", "MASCULINO"), f("ângela", "FEMININO"), f("Bruno", "MASCULINO"), f("Ana", "FEMININO"), f("Caio", null), f("Davi", "")]);
  assert.deepEqual(r.MASCULINO.map((x) => x.nome), ["Bruno", "Zeca"]);
  assert.deepEqual(r.FEMININO.map((x) => x.nome), ["Ana", "ângela"]);
  assert.deepEqual(r.semSexo.map((x) => x.nome), ["Caio", "Davi"]);
});

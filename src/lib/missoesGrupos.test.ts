import { test } from "node:test";
import assert from "node:assert/strict";
import { gruposDeMissoes, moverNaLista, ordenarMissoes } from "./missoes";

test("Trocar missão: grupos por tipo e edição da mais nova para a mais antiga, sem número no fim", () => {
  const ms = [
    { id: 1, nome: "6º Senior Anitápolis", tipo: "SENIOR" },
    { id: 2, nome: "12º Sênior - São José", tipo: "SENIOR" },
    { id: 3, nome: "3º FAC", tipo: "FAC" },
    { id: 4, nome: "MISSÕES INTERNACIONAIS", tipo: "SENIOR" },
    { id: 5, nome: "24º Acampamento Sênior", tipo: "SENIOR" },
    { id: 6, nome: "25º Acampamento Sênior", tipo: "SENIOR" },
    { id: 7, nome: "8 Senior São José", tipo: "SENIOR" },
  ];
  const g = gruposDeMissoes(ms);
  assert.deepEqual(g.map((x) => x.rotulo), ["Sênior", "FAC"]);
  assert.deepEqual(g[0].missoes.map((m) => m.id), [6, 5, 2, 7, 1, 4]);
});

test("ordem à mão: ordenadas por posição; as sem posição (novas) vêm antes, na ordem automática", () => {
  const ms = [
    { id: 1, nome: "23º Sênior", tipo: "SENIOR", ordem: 2 },
    { id: 2, nome: "24º Sênior", tipo: "SENIOR", ordem: 3 },
    { id: 3, nome: "MISSÕES INTERNACIONAIS", tipo: "SENIOR", ordem: 1 },
    { id: 4, nome: "25º Sênior", tipo: "SENIOR", ordem: null },
  ];
  assert.deepEqual(ordenarMissoes(ms).map((m) => m.id), [4, 3, 1, 2]);
  assert.deepEqual(gruposDeMissoes(ms)[0].missoes.map((m) => m.id), [4, 3, 1, 2]);
});

test("mover na lista: cima, baixo, topo e fim, sem passar das pontas", () => {
  const l = [1, 2, 3, 4];
  assert.deepEqual(moverNaLista(l, 3, "cima"), [1, 3, 2, 4]);
  assert.deepEqual(moverNaLista(l, 2, "baixo"), [1, 3, 2, 4]);
  assert.deepEqual(moverNaLista(l, 4, "topo"), [4, 1, 2, 3]);
  assert.deepEqual(moverNaLista(l, 1, "fim"), [2, 3, 4, 1]);
  assert.deepEqual(moverNaLista(l, 1, "cima"), [1, 2, 3, 4]);
  assert.deepEqual(moverNaLista(l, 4, "baixo"), [1, 2, 3, 4]);
  assert.deepEqual(moverNaLista(l, 9, "topo"), [1, 2, 3, 4]);
});

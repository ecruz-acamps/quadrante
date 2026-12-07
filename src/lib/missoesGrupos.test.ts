import { test } from "node:test";
import assert from "node:assert/strict";
import { gruposDeMissoes } from "./missoes";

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

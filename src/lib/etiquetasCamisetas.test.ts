import { test } from "node:test";
import assert from "node:assert/strict";
import { MODELOS_ETIQUETA, emFolhas, lerModelo, lerPular, ordenarEtiquetas, porFolha } from "./etiquetasCamisetas";

test("modelos cabem no papel (nenhuma etiqueta passa da borda)", () => {
  for (const m of MODELOS_ETIQUETA) {
    assert.ok(m.margemEsquerda + (m.colunas - 1) * m.passoH + m.largura <= m.larguraPapel + 0.01, m.id);
    assert.ok(m.margemTopo + (m.linhas - 1) * m.passoV + m.altura <= m.alturaPapel + 0.01, m.id);
    assert.ok(m.passoH >= m.largura && m.passoV >= m.altura, m.id);
  }
  assert.equal(lerModelo("x").id, "A4263");
  assert.equal(porFolha(lerModelo("A4256")), 33);
});

test("ordem: por tribo e alfabética dentro dela; sem tribo no fim", () => {
  const r = ordenarEtiquetas(
    [
      { nome: "Zé", tribo: "TRIBO AZUL" },
      { nome: "Ana", tribo: null },
      { nome: "Bia", tribo: "TRIBO VERDE" },
      { nome: "ângelo", tribo: "TRIBO AZUL" },
    ],
    ["TRIBO AZUL", "TRIBO VERDE"],
  );
  assert.deepEqual(r.map((x) => x.nome), ["ângelo", "Zé", "Bia", "Ana"]);
});

test("folhas: pula as etiquetas já usadas da primeira folha", () => {
  const m = lerModelo("A4263"); // 14 por folha
  assert.equal(lerPular("3", m), 2);
  for (const v of [undefined, "0", "15", "abc"]) assert.equal(lerPular(v, m), 0);
  const folhas = emFolhas(Array.from({ length: 20 }, (_, i) => i + 1), m, 2);
  assert.equal(folhas.length, 2);
  assert.deepEqual(folhas[0].slice(0, 3), [null, null, 1]);
  assert.equal(folhas[0].length, 14);
  assert.deepEqual(folhas[1], [13, 14, 15, 16, 17, 18, 19, 20]);
});

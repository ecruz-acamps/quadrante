import { test } from "node:test";
import assert from "node:assert/strict";
import { resumoNucleos } from "./controleNucleos";

test("resumoNucleos: faltam = recebidas - cadastradas; a mais quando passa; núcleo antigo entra no fim", () => {
  const { linhas, total } = resumoNucleos(
    new Map([["ANGELINA", 10], ["AGUAS MORNAS", 5]]),
    new Map([["ANGELINA", 7], ["AGUAS MORNAS", 6], ["Núcleo Antigo", 2]]),
  );
  const ang = linhas.find((l) => l.nucleo === "ANGELINA")!;
  assert.deepEqual([ang.recebidas, ang.cadastradas, ang.faltam, ang.aMais], [10, 7, 3, 0]);
  const ag = linhas.find((l) => l.nucleo === "AGUAS MORNAS")!;
  assert.deepEqual([ag.faltam, ag.aMais], [0, 1]);
  assert.equal(linhas[0].nucleo, "AGUAS MORNAS"); // ordem da lista oficial
  assert.equal(linhas.at(-1)!.nucleo, "Núcleo Antigo");
  assert.equal(linhas.at(-1)!.foraDaLista, true);
  assert.equal(linhas.length, 17); // 16 da lista + 1 antigo
  assert.deepEqual(total, { recebidas: 15, cadastradas: 15, faltam: 3, aMais: 3, aConferir: 0 });
});

test("resumoNucleos com ficha online: recebidas = criadas; a conferir por núcleo; núcleo só das online também entra", () => {
  const { linhas, total } = resumoNucleos(
    new Map([["ANGELINA", 40], ["Núcleo Novo", 3]]),
    new Map([["ANGELINA", 25]]),
    new Map([["ANGELINA", 6]]),
  );
  const ang = linhas.find((l) => l.nucleo === "ANGELINA")!;
  assert.deepEqual([ang.recebidas, ang.cadastradas, ang.faltam, ang.aConferir], [40, 25, 15, 6]);
  assert.equal(linhas.at(-1)!.nucleo, "Núcleo Novo");
  assert.deepEqual([total.recebidas, total.aConferir], [43, 6]);
});

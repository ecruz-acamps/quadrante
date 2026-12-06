import { test } from "node:test";
import assert from "node:assert/strict";
import { missaoAnteriorDoTipo, type MissaoOrdem } from "./liderAnterior";

const m = (id: number, nome: string, tipo: string, anoCalendario: number | null = null, mes: number | null = null): MissaoOrdem => ({ id, nome, tipo, anoCalendario, mes });

test("pega a missão do mesmo tipo logo antes, ignorando outros tipos", () => {
  const l = [m(1, "10º Sênior", "SENIOR"), m(2, "11º Sênior", "SENIOR"), m(3, "5º Juvenil", "JUVENIL"), m(4, "12º Sênior", "SENIOR")];
  assert.equal(missaoAnteriorDoTipo(l[3], l)?.id, 2);
  assert.equal(missaoAnteriorDoTipo(l[1], l)?.id, 1);
  assert.equal(missaoAnteriorDoTipo(l[0], l), null);
  assert.equal(missaoAnteriorDoTipo(l[2], l), null);
});

test("a data (ano e mês) manda quando as duas missões têm", () => {
  const l = [m(1, "30º Sênior", "SENIOR", 2025, 3), m(2, "2º Sênior", "SENIOR", 2025, 9), m(3, "Sênior novo", "SENIOR", 2026, 3)];
  assert.equal(missaoAnteriorDoTipo(l[2], l)?.id, 2);
});

test("missão posterior ao destino não conta", () => {
  const l = [m(1, "11º Sênior", "SENIOR"), m(2, "12º Sênior", "SENIOR")];
  assert.equal(missaoAnteriorDoTipo(l[0], l), null);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MENSAGEM_DIRETOR, dataBR, geladeiraAtiva, geladeiraVale, hojeSP, podeColocarNaGeladeira, podeTirarDaGeladeira,
  podeVerMotivoGeladeira, textoGeladeira, validarGeladeira,
} from "./geladeiraRegras";

test("hoje no fuso de Brasília (23h de SP já é o dia seguinte em UTC)", () => {
  assert.equal(hojeSP(new Date("2026-12-05T02:30:00Z")), "2026-12-04");
  assert.equal(dataBR("2027-06-30"), "30/06/2027");
});

test("vale até o último dia, inclusive; retirada ou vencida não vale", () => {
  assert.equal(geladeiraVale({ ate: "2026-12-04", retiradaEm: null }, "2026-12-04"), true);
  assert.equal(geladeiraVale({ ate: "2026-12-03", retiradaEm: null }, "2026-12-04"), false);
  assert.equal(geladeiraVale({ ate: "2027-01-01", retiradaEm: new Date() }, "2026-12-04"), false);
  const ativa = geladeiraAtiva(
    [{ ate: "2026-01-01", retiradaEm: null }, { ate: "2027-05-01", retiradaEm: null }, { ate: "2028-01-01", retiradaEm: new Date() }],
    "2026-12-04",
  );
  assert.equal(ativa?.ate, "2027-05-01");
  assert.equal(geladeiraAtiva([], "2026-12-04"), null);
});

test("quem coloca, quem tira e quem vê o motivo", () => {
  assert.deepEqual(["SUPER", "ADMIN", "COORDENADOR", "SERVO_SECRETARIA"].map(podeColocarNaGeladeira), [true, true, false, false]);
  assert.deepEqual(["SUPER", "ADMIN", "COORDENADOR"].map(podeTirarDaGeladeira), [true, false, false]);
  assert.deepEqual(["SUPER", "ADMIN", "COORDENADOR", "SERVO_SECRETARIA"].map(podeVerMotivoGeladeira), [true, true, false, false]);
});

test("validação: data escolhida (hoje até 10 anos) e motivo", () => {
  const hoje = "2026-12-04";
  assert.deepEqual(validarGeladeira({ ate: "2027-06-30", motivo: "  faltou   à formação ", solicitadoPor: "  Padre   João " }, hoje), {
    ate: "2027-06-30", motivo: "faltou à formação", solicitadoPor: "Padre João",
  });
  assert.deepEqual(validarGeladeira({ ate: "2026-12-04", motivo: "abc", solicitadoPor: "Ana" }, hoje), { ate: "2026-12-04", motivo: "abc", solicitadoPor: "Ana" });
  for (const ruim of [
    { ate: "2026-12-03", motivo: "abc" }, { ate: "", motivo: "abc" }, { ate: "30/06/2027", motivo: "abc" },
    { ate: "2037-12-05", motivo: "abc" }, { ate: "2027-06-30", motivo: " a " },
  ].map((x) => ({ ...x, solicitadoPor: "Padre João" }))) assert.ok("erro" in validarGeladeira(ruim, hoje), JSON.stringify(ruim));
});

test("texto do bloqueio: motivo para quem pode ver; diretor espiritual para os demais", () => {
  assert.equal(textoGeladeira({ ate: "2027-06-30", motivo: "faltou à formação" }), "Na geladeira até 30/06/2027. Motivo: faltou à formação");
  assert.equal(textoGeladeira({ ate: "2027-06-30", motivo: null }), `Na geladeira até 30/06/2027. ${MENSAGEM_DIRETOR}`);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { bloqueadaPorCpfOuNome, mensagemBloqueio, podeBloquear, podeVerMotivoBloqueio, validarMotivoBloqueio } from "./bloqueioRegras";

test("só o SUPER bloqueia; SUPER e ADMIN veem o motivo", () => {
  assert.equal(podeBloquear("SUPER"), true);
  for (const r of ["ADMIN", "COORDENADOR", "SERVO_SECRETARIA"]) assert.equal(podeBloquear(r), false, r);
  assert.equal(podeVerMotivoBloqueio("ADMIN"), true);
  assert.equal(podeVerMotivoBloqueio("COORDENADOR"), false);
});

test("motivo obrigatório, de 3 a 1000 caracteres, espaços normalizados", () => {
  assert.deepEqual(validarMotivoBloqueio("  falta   grave "), { motivo: "falta grave" });
  assert.ok("erro" in validarMotivoBloqueio("ab"));
  assert.ok("erro" in validarMotivoBloqueio("x".repeat(1001)));
  assert.ok("erro" in validarMotivoBloqueio(undefined));
});

test("mensagem: motivo só para SUPER/ADMIN", () => {
  assert.match(mensagemBloqueio({ nome: "Ana", motivo: "falta grave" }, "ADMIN"), /Ana está bloqueado\(a\).*Motivo: falta grave/);
  const coord = mensagemBloqueio({ nome: "Ana", motivo: "falta grave" }, "COORDENADOR");
  assert.doesNotMatch(coord, /falta grave/);
  assert.match(coord, /Só o SUPER desbloqueia/);
});

test("acha a pessoa bloqueada pelo CPF (só dígitos) ou pelo nome igual", () => {
  const b = [
    { id: 1, nome: "Maria  da Silva", cpf: "123.456.789-09" },
    { id: 2, nome: "João", cpf: null },
  ];
  assert.equal(bloqueadaPorCpfOuNome(b, "12345678909", "Outro Nome")?.id, 1);
  assert.equal(bloqueadaPorCpfOuNome(b, null, " maria da silva ")?.id, 1);
  assert.equal(bloqueadaPorCpfOuNome(b, "", "JOÃO")?.id, 2);
  assert.equal(bloqueadaPorCpfOuNome(b, "123", "Ninguém"), null); // CPF incompleto não casa
  assert.equal(bloqueadaPorCpfOuNome(b, "98765432100", "Ninguém"), null);
});

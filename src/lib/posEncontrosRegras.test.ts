import { test } from "node:test";
import assert from "node:assert/strict";
import { mesmaPessoa } from "./posEncontrosRegras";

test("mesma pessoa: CPF quando os dois têm; senão o nome sem acento e caixa", () => {
  assert.ok(mesmaPessoa({ nome: "Dario", cpf: "529.982.247-25" }, { nome: "DARIO SILVA", cpf: "52998224725" }));
  assert.ok(!mesmaPessoa({ nome: "Dario Silva", cpf: "52998224725" }, { nome: "Dario Silva", cpf: "11122233344" }));
  assert.ok(mesmaPessoa({ nome: "Dário  Silva", cpf: null }, { nome: "DARIO SILVA", cpf: "52998224725" }));
  assert.ok(mesmaPessoa({ nome: "João", cpf: "123" }, { nome: "joao", cpf: null }));
  assert.ok(!mesmaPessoa({ nome: "Dario", cpf: null }, { nome: "Dario Silva", cpf: null }));
  assert.ok(!mesmaPessoa({ nome: "", cpf: null }, { nome: "", cpf: null }));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { nuncaServiram, type PessoaComServos } from "./nuncaServiram";

const encerrada = { nome: "20º Sênior", encerradaEm: new Date("2025-01-01") };
const aberta = { nome: "25º Sênior", encerradaEm: null };
const pessoa = (id: number, nome: string, cpf: string | null, servos: PessoaComServos["servos"] = []): PessoaComServos => ({ id, nome, cpf, celular: null, servos });

test("quem serviu (ATIVO numa missão encerrada) sai da lista; o resto fica com a situação", () => {
  const pessoas = [
    pessoa(1, "Ana Souza", "111.111.111-11", [{ status: "ATIVO", missao: encerrada }]),
    pessoa(2, "Bruno Lima", null, [{ status: "RECUSOU", missao: encerrada }, { status: "ATIVO", missao: aberta }]),
    pessoa(3, "Carla Dias", null, [{ status: "DESISTIU", missao: encerrada }]),
  ];
  const fichas = [
    { id: 10, nome: "ANA SOUZA", cpf: "11111111111" }, // serviu: fora
    { id: 11, nome: "Bruno Lima", cpf: null }, // recusou e está servindo agora (ainda não concluiu)
    { id: 12, nome: "Cárla Dias", cpf: null }, // desistiu (nome com acento diferente)
    { id: 13, nome: "Davi Rocha", cpf: null }, // nunca foi servo
  ];
  const r = nuncaServiram(fichas, pessoas);
  assert.deepEqual(r.map((x) => x.ficha.id), [11, 12, 13]);
  assert.deepEqual(r[0].situacao, { tipo: "CHAMADO", recusou: ["20º Sênior"], desistiu: [], servindoAgora: ["25º Sênior"] });
  assert.equal(r[0].pessoa?.id, 2);
  assert.deepEqual(r[1].situacao, { tipo: "CHAMADO", recusou: [], desistiu: ["20º Sênior"], servindoAgora: [] });
  assert.deepEqual(r[2], { ficha: fichas[3], pessoa: null, situacao: { tipo: "NUNCA_CHAMADO" } });
});

test("com CPF dos dois lados vale o CPF: homônimo com outro CPF não conta como a mesma pessoa", () => {
  const pessoas = [pessoa(1, "Ana Souza", "22222222222", [{ status: "ATIVO", missao: encerrada }])];
  const r = nuncaServiram([{ id: 10, nome: "Ana Souza", cpf: "33333333333" }], pessoas);
  assert.equal(r.length, 1);
  assert.equal(r[0].pessoa, null);
});

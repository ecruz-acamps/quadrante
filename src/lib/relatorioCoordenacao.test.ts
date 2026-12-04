import { test } from "node:test";
import assert from "node:assert/strict";
import { montarRelatorio, type Participacao } from "./relatorioCoordenacao";

let id = 0;
const p = (nome: string, missaoNome: string, setor: string, funcao: string, extra: Partial<Participacao> = {}): Participacao => ({
  pessoaId: { Ana: 1, Bia: 2, Caio: 3, Davi: 4 }[nome] ?? 99,
  nome,
  missaoId: Number(missaoNome.match(/\d+/)?.[0] ?? ++id) + (extra.missaoTipo === "JUVENIL" ? 1000 : 0),
  missaoNome,
  missaoTipo: "SENIOR",
  anoCalendario: null,
  mes: null,
  setor,
  funcao,
  ...extra,
});

const dados = [
  p("Ana", "22º Sênior", "COORDENADORES DA MISSÃO", "COORDENADOR"),
  p("Ana", "20º Sênior", "COORDENADORES DA MISSÃO", "AUXILIAR"),
  p("Ana", "18º Sênior", "COZINHA", "COORDENADOR"),
  p("Bia", "21º Sênior", "COORDENADORES DA MISSÃO", "APOIO"),
  p("Bia", "21º Sênior", "MÚSICA", "INTEGRANTE"), // integrante não entra
  p("Caio", "22º Sênior", "COZINHA", "AUXILIAR"),
  p("Caio", "23º Sênior", "TROPA DE ELITE", "COORDENADOR"),
  p("Davi", "10º Juvenil", "COZINHA", "APOIO", { missaoTipo: "JUVENIL" }),
];

test("separa coordenação da missão e dos setores; só coordenador, auxiliar e apoio", () => {
  const r = montarRelatorio(dados);
  assert.deepEqual(r.missao.map((l) => [l.nome, l.total]), [["Ana", 2], ["Bia", 1]]);
  assert.deepEqual(r.setores.map((l) => [l.nome, l.total]), [["Caio", 2], ["Ana", 1], ["Davi", 1]]);
});

test("missões em ordem (da mais antiga) e contagem por função", () => {
  const ana = montarRelatorio(dados).missao[0];
  assert.deepEqual(ana.vezes.map((v) => [v.missaoNome, v.funcao]), [["20º Sênior", "AUXILIAR"], ["22º Sênior", "COORDENADOR"]]);
  assert.deepEqual(ana.porFuncao, { COORDENADOR: 1, AUXILIAR: 1, APOIO: 0 });
});

test("ano e mês da missão valem mais que o número da edição", () => {
  const r = montarRelatorio([
    p("Ana", "5º Juvenil", "COZINHA", "APOIO", { missaoTipo: "JUVENIL", anoCalendario: 2025, mes: 3 }),
    p("Ana", "20º Sênior", "COZINHA", "COORDENADOR", { anoCalendario: 2024, mes: 11 }),
  ]);
  assert.deepEqual(r.setores[0].vezes.map((v) => v.missaoNome), ["20º Sênior", "5º Juvenil"]);
});

test("filtros: tipo de missão, setor, função e nome", () => {
  assert.deepEqual(montarRelatorio(dados, { tipo: "JUVENIL" }).setores.map((l) => l.nome), ["Davi"]);
  assert.deepEqual(montarRelatorio(dados, { tipo: "JUVENIL" }).missao, []);
  const cozinha = montarRelatorio(dados, { setor: "COZINHA" });
  assert.deepEqual(cozinha.setores.map((l) => l.nome), ["Ana", "Caio", "Davi"]);
  assert.deepEqual(cozinha.missao, []);
  assert.deepEqual(montarRelatorio(dados, { setor: "COORDENADORES DA MISSÃO" }).setores, []);
  assert.deepEqual(montarRelatorio(dados, { funcao: "COORDENADOR" }).missao.map((l) => l.nome), ["Ana"]);
  assert.deepEqual(montarRelatorio(dados, { q: "caio" }).setores.map((l) => l.nome), ["Caio"]);
});

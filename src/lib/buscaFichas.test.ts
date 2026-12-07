import { test } from "node:test";
import assert from "node:assert/strict";
import { filtrarFichas, filtrarOpcoes } from "./buscaFichas";

const fichas = [
  { numero: 12, nome: "Tânia Beppler Vieira", nucleo: "PALHOÇA - CENTRO", cpf: "111.222.333-44", celular: "(48) 99999-0001", tribo: { nome: "TRIBO AZUL" } },
  { numero: 7, nome: "Marcos Antonio Martins", nucleo: "ANGELINA", cpf: "55566677788", celular: "48988887777", tribo: null },
  { numero: 120, nome: "José da Silva", nucleo: "SÃO JOSÉ - SÃO PEDRO", cpf: null, celular: null, tribo: { nome: "TRIBO VERDE" } },
];
const nomes = (q: string) => filtrarFichas(fichas, q).map((f) => f.nome);

test("busca vazia mostra todas", () => {
  assert.equal(filtrarFichas(fichas, "  ").length, 3);
});

test("nome sem diferenciar acento e maiúsculas, várias palavras", () => {
  assert.deepEqual(nomes("tania"), ["Tânia Beppler Vieira"]);
  assert.deepEqual(nomes("JOSE silva"), ["José da Silva"]);
  assert.deepEqual(nomes("marcos vieira"), []);
});

test("núcleo e tribo", () => {
  assert.deepEqual(nomes("palhoca"), ["Tânia Beppler Vieira"]);
  assert.deepEqual(nomes("são josé"), ["José da Silva"]);
  assert.deepEqual(nomes("verde"), ["José da Silva"]);
});

test("número da ficha é exato (12 não traz 120)", () => {
  assert.deepEqual(nomes("12"), ["Tânia Beppler Vieira"]);
  assert.deepEqual(nomes("120"), ["José da Silva"]);
});

test("CPF e telefone pelos dígitos, com ou sem pontuação", () => {
  assert.deepEqual(nomes("111.222.333-44"), ["Tânia Beppler Vieira"]);
  assert.deepEqual(nomes("55566677788"), ["Marcos Antonio Martins"]);
  assert.deepEqual(nomes("(48) 98888-7777"), ["Marcos Antonio Martins"]);
  assert.deepEqual(nomes("0001"), ["Tânia Beppler Vieira"]);
});

test("busca do alerta de parentesco: nome sem acento ou nº da ficha; líderes só por nome", () => {
  const opcoes = [
    { valor: "ficha:1", rotulo: "7 — João Ávila", grupo: "Fichas", nome: "João Ávila", numero: 7 },
    { valor: "ficha:2", rotulo: "17 — Maria Souza", grupo: "Fichas", nome: "Maria Souza", numero: 17 },
    { valor: "lider:9", rotulo: "Líder: Joana Ávila", grupo: "Líderes", nome: "Joana Ávila" },
  ];
  const valores = (q: string) => filtrarOpcoes(opcoes, q).map((o) => o.valor);
  assert.deepEqual(valores(""), ["ficha:1", "ficha:2", "lider:9"]);
  assert.deepEqual(valores("avila"), ["ficha:1", "lider:9"]);
  assert.deepEqual(valores("joao avi"), ["ficha:1"]);
  assert.deepEqual(valores("17"), ["ficha:2"]);
  assert.deepEqual(valores("7"), ["ficha:1"]);
});

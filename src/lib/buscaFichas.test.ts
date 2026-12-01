import { test } from "node:test";
import assert from "node:assert/strict";
import { filtrarFichas } from "./buscaFichas";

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

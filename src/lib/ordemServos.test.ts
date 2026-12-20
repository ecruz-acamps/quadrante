import { test } from "node:test";
import assert from "node:assert/strict";
import { compararServos, moverNaOrdem } from "./ordemServos";

const s = (id: number, nome: string, funcao = "INTEGRANTE", ordem: number | null = null) => ({ id, funcao, ordem, pessoa: { nome } });
const nomes = (l: ReturnType<typeof s>[]) => [...l].sort(compararServos).map((x) => x.pessoa.nome);

test("sem ordem escolhida: função e depois ordem alfabética (com acento)", () => {
  assert.deepEqual(nomes([s(1, "Zeca"), s(2, "Ângela"), s(3, "Bruno", "COORDENADOR"), s(4, "Carla", "AUXILIAR")]), [
    "Bruno",
    "Carla",
    "Ângela",
    "Zeca",
  ]);
});

test("ordem escolhida vale dentro da função; quem não tem ordem vai depois, por nome", () => {
  assert.deepEqual(nomes([s(1, "Ana", "INTEGRANTE", 2), s(2, "Bia", "INTEGRANTE", 1), s(3, "Caio"), s(4, "Duda", "COORDENADOR", 9)]), [
    "Duda",
    "Bia",
    "Ana",
    "Caio",
  ]);
});

test("moverNaOrdem: sobe e desce uma posição e numera o setor inteiro", () => {
  const setor = [s(1, "Ana"), s(2, "Bia"), s(3, "Caio"), s(4, "Duda", "COORDENADOR")];
  assert.deepEqual(moverNaOrdem(setor, 3, "subir"), [
    { id: 4, ordem: 1 },
    { id: 1, ordem: 2 },
    { id: 3, ordem: 3 },
    { id: 2, ordem: 4 },
  ]);
  assert.deepEqual(moverNaOrdem(setor, 1, "descer")?.map((x) => x.id), [4, 2, 1, 3]);
});

test("moverNaOrdem: não passa o primeiro/último nem atravessa a função", () => {
  const setor = [s(1, "Ana"), s(2, "Bia"), s(4, "Duda", "COORDENADOR")];
  assert.equal(moverNaOrdem(setor, 1, "subir"), null); // Ana é a primeira integrante: acima dela está a coordenadora
  assert.equal(moverNaOrdem(setor, 2, "descer"), null);
  assert.equal(moverNaOrdem(setor, 4, "descer"), null);
  assert.equal(moverNaOrdem(setor, 99, "subir"), null);
});

const c = (id: number, nome: string, ordem: number | null, confirmado: boolean, status = "ATIVO", funcao = "INTEGRANTE") => ({
  id,
  funcao,
  ordem,
  confirmado,
  status,
  pessoa: { nome },
});

test("quem deu Sim sobe para o topo da função, em ordem alfabética; o resto segue as setas", () => {
  const setor = [c(1, "Zeca", 1, false), c(2, "Bia", 2, true), c(3, "Ana", 3, false), c(4, "Ângela", 4, true), c(5, "Duda", null, true, "ATIVO", "COORDENADOR")];
  assert.deepEqual([...setor].sort(compararServos).map((x) => x.pessoa.nome), ["Duda", "Ângela", "Bia", "Zeca", "Ana"]);
});

test("confirmado que recusou/desistiu não conta como Sim", () => {
  assert.deepEqual([c(1, "Ana", 1, false), c(2, "Bia", 2, true, "RECUSOU")].sort(compararServos).map((x) => x.pessoa.nome), ["Ana", "Bia"]);
});

test("moverNaOrdem: setas só entre quem ainda não deu Sim", () => {
  const setor = [c(1, "Bia", 1, true), c(2, "Caio", 2, false), c(3, "Davi", 3, false)];
  assert.equal(moverNaOrdem(setor, 1, "descer"), null); // quem deu Sim não se move
  assert.equal(moverNaOrdem(setor, 2, "subir"), null); // não passa por cima de quem deu Sim
  assert.deepEqual(moverNaOrdem(setor, 3, "subir")?.map((x) => x.id), [1, 3, 2]);
});

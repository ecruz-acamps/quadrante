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

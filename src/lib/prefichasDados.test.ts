import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveValida, dadosAcampamento, lerRelatorio, participantesDaMissao, resumoRelatorio, separarNaoEncontrados, validarUrlPrefichas } from "./prefichasDados";

test("endereço das pré-fichas: só origem, aceita sem https e recusa lixo", () => {
  assert.deepEqual(validarUrlPrefichas(" https://prefichas.exemplo.org/admin/ "), { url: "https://prefichas.exemplo.org" });
  assert.deepEqual(validarUrlPrefichas("prefichas.exemplo.org"), { url: "https://prefichas.exemplo.org" });
  assert.deepEqual(validarUrlPrefichas("http://10.0.0.5:3000"), { url: "http://10.0.0.5:3000" });
  assert.ok("erro" in validarUrlPrefichas(""));
  assert.ok("erro" in validarUrlPrefichas("ftp://x.org"));
  assert.ok("erro" in validarUrlPrefichas("https://user:senha@x.org"));
});

test("chave de integração: pfq_ + 40 caracteres", () => {
  assert.ok(chaveValida("pfq_" + "a".repeat(40)));
  assert.ok(!chaveValida("pfq_curta"));
  assert.ok(!chaveValida("abc_" + "a".repeat(40)));
});

test("missão vira acampamento: edição é o número e o tipo é a modalidade", () => {
  assert.deepEqual(dadosAcampamento({ tipo: "SENIOR", ano: 23, dataInicio: "2027-01-10", dataFim: "" }), {
    numero: 23,
    modalidade: "senior",
    data_inicio: "2027-01-10",
    data_fim: null,
  });
});

test("neocampistas enviados com CPF e tribo (sem tribo vai null)", () => {
  assert.deepEqual(
    participantesDaMissao([
      { nome: "Ana", cpf: "111.222.333-44", tribo: { nome: "TRIBO AZUL" } },
      { nome: "Bia", cpf: null, tribo: null },
    ]),
    [
      { cpf: "111.222.333-44", nome: "Ana", tribo: "TRIBO AZUL" },
      { cpf: "", nome: "Bia", tribo: null },
    ],
  );
});

test("relatório: lê o JSON gravado e resume em uma linha", () => {
  const r = {
    acampamento: "23º Sênior",
    tiradosDaFila: [{ cpf: "1", nome: "A" }, { cpf: "2", nome: "B" }],
    triboAtualizada: [],
    semMudanca: 1,
    voltaramParaFila: [{ cpf: "3", nome: "C" }],
    naoEncontrados: [{ cpf: "4", nome: "D" }],
    cpfInvalido: [],
    tribosDesconhecidas: [],
  };
  assert.deepEqual(lerRelatorio(JSON.stringify(r)), r);
  assert.equal(lerRelatorio("lixo"), null);
  assert.equal(lerRelatorio(null), null);
  assert.equal(resumoRelatorio(r), "2 tirado(s) da fila · 1 já registrado(s) · 1 voltou(aram) para a fila · 1 CPF(s) não encontrado(s)");
});

test("não encontrados: talvez (mesmo nome, outro CPF), sem pré-ficha e pré-fichas antigas", () => {
  const r = {
    acampamento: "23º Sênior",
    tiradosDaFila: [],
    triboAtualizada: [],
    semMudanca: 0,
    voltaramParaFila: [],
    naoEncontrados: [
      { cpf: "66677788800", nome: "FABIO", talvez: [{ nome: "Fábio Digitado", cpf: "66677788899" }] },
      { cpf: "77788899900", nome: "GIL", talvez: [] },
      { cpf: "88899900011", nome: "HUGO" },
    ],
    cpfInvalido: [],
    tribosDesconhecidas: [],
  };
  assert.deepEqual(separarNaoEncontrados(r), {
    talvez: ["FABIO (666.777.888-00) → talvez seja Fábio Digitado (666.777.888-99)"],
    semPreficha: ["GIL (777.888.999-00)"],
    antigos: ["HUGO (888.999.000-11)"],
  });
  assert.equal(
    resumoRelatorio(r),
    "0 tirado(s) da fila · 1 com CPF que não bate (talvez digitado errado) · 1 sem pré-ficha · 1 CPF(s) não encontrado(s)",
  );
});

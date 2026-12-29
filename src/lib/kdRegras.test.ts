import { test } from "node:test";
import assert from "node:assert/strict";
import { acharServo, assinarPasse, lerPasse, nomeConfere, publicoDoSetor, resumirKd } from "./kdRegras";

test("público: LÍDERES responde o KD dos líderes", () => {
  assert.equal(publicoDoSetor("LÍDERES"), "LIDERES");
  assert.equal(publicoDoSetor("Lideres"), "LIDERES");
  assert.equal(publicoDoSetor("COZINHA"), "SERVOS");
});

test("nomeConfere: igual sem acento, ou primeiro nome + palavras presentes; nome só não basta", () => {
  assert.ok(nomeConfere("JOAO DA SILVA", "João da Silva"));
  assert.ok(nomeConfere("Maria Souza", "Maria Aparecida de Souza"));
  assert.ok(!nomeConfere("Maria", "Maria Aparecida de Souza"));
  assert.ok(!nomeConfere("Ana Souza", "Maria Aparecida de Souza"));
  assert.ok(!nomeConfere("Maria Lima", "Maria Aparecida de Souza"));
});

test("acharServo: nome + 4 últimos dígitos do celular; ambíguo ou errado não acha", () => {
  const servos = [
    { id: 1, nome: "Maria Aparecida de Souza", celular: "(48) 99123-4567", setor: "COZINHA" },
    { id: 2, nome: "Maria Souza", celular: "48988884567", setor: "TEATRO" },
    { id: 3, nome: "Pedro Lima", celular: null, setor: "LÍDERES" },
  ];
  assert.equal(acharServo(servos, "Maria Aparecida Souza", "4567")?.id, 1);
  assert.equal(acharServo(servos, "Maria Souza", "4567"), null); // duas Marias Souza com o mesmo final: não escolhe
  assert.equal(acharServo(servos, "Maria Aparecida de Souza", "0000"), null);
  assert.equal(acharServo(servos, "Pedro Lima", "1234"), null); // sem celular cadastrado
  assert.equal(acharServo(servos, "Maria Aparecida de Souza", "45"), null);
});

test("passe: assinado, da missão certa e com validade", () => {
  const p = assinarPasse(7, 42, "segredo", 1_000_000);
  assert.equal(lerPasse(p, 7, "segredo", 1_000_000), 42);
  assert.equal(lerPasse(p, 8, "segredo", 1_000_000), null);
  assert.equal(lerPasse(p, 7, "outro", 1_000_000), null);
  assert.equal(lerPasse(p.replace(".42.", ".43."), 7, "segredo", 1_000_000), null);
  assert.equal(lerPasse(p, 7, "segredo", 1_000_000 + 3 * 3600_000), null);
});

test("resumirKd: contagens, média, textos sem nome e setor pequeno escondido", () => {
  const perguntas = [
    { id: 1, titulo: "Nota", tipo: "NUMERO", opcoes: [] },
    { id: 2, titulo: "Voltaria?", tipo: "SIM_NAO", opcoes: [] },
    { id: 3, titulo: "Crítica", tipo: "TEXTO_LONGO", opcoes: [] },
    { id: 4, titulo: "O que gostou", tipo: "ESCOLHA_VARIAS", opcoes: ["Capela", "Comida"] },
  ];
  const r = (id: number, setor: string, v: [number, string | string[]][]) => ({ id, setor, respostas: v.map(([perguntaId, valor]) => ({ perguntaId, titulo: "", tipo: "TEXTO_CURTO" as const, valor })) });
  const respostas = [
    r(10, "COZINHA", [[1, "10"], [2, "Sim"], [3, "Faltou água"], [4, ["Capela", "Comida"]]]),
    r(11, "COZINHA", [[1, "8"], [2, "Sim"], [4, ["Comida"]]]),
    r(12, "COZINHA", [[1, "9"], [2, "Não"]]),
    r(13, "TEATRO", [[2, "Sim"], [3, "Coordenação ausente"]]),
  ];
  const [nota, voltaria, critica, gostou] = resumirKd(perguntas, respostas);
  assert.equal(nota.tipo === "NUMERO" && nota.media, 9);
  assert.deepEqual(voltaria.tipo === "CONTAGEM" && voltaria.contagem, [{ opcao: "Sim", qtd: 3 }, { opcao: "Não", qtd: 1 }]);
  assert.deepEqual(critica.tipo === "TEXTO" && critica.textos, [
    { respostaId: 10, setor: "COZINHA", texto: "Faltou água" },
    { respostaId: 13, setor: "setor com poucas respostas", texto: "Coordenação ausente" },
  ]);
  assert.deepEqual(gostou.tipo === "CONTAGEM" && gostou.contagem, [{ opcao: "Capela", qtd: 1 }, { opcao: "Comida", qtd: 2 }]);
  const [sem] = resumirKd([{ id: 5, titulo: "Nota", tipo: "ESCOLHA_UMA", opcoes: ["1", "2", "3"] }], [r(20, "X", [[5, "3"]])]);
  assert.deepEqual(sem.tipo === "CONTAGEM" && sem.contagem, [{ opcao: "1", qtd: 0 }, { opcao: "2", qtd: 0 }, { opcao: "3", qtd: 1 }]);
});

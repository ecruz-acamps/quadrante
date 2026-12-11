import { test } from "node:test";
import assert from "node:assert/strict";
import { jpegAceito, planejarFotos } from "./fotosPrefichas";

test("planejar fotos: baixa novas e trocadas, mantém iguais e apaga as que sumiram", () => {
  const remotas = [
    { ref: 1, id: 10, versao: 100, por: "cpf" as const },           // igual: mantém
    { ref: 2, id: 20, versao: 250, por: "cpf" as const },           // trocou a foto
    { ref: 3, id: 30, versao: 300, por: "nome_telefone" as const }, // nova
    { ref: 4, id: 41, versao: 400, por: "cpf" as const },           // mudou de conta
  ];
  const locais = [
    { pessoaId: 1, versao: "100", participanteId: 10 },
    { pessoaId: 2, versao: "200", participanteId: 20 },
    { pessoaId: 4, versao: "400", participanteId: 40 },
    { pessoaId: 5, versao: "500", participanteId: 50 },             // tirou a foto lá
  ];
  const p = planejarFotos(remotas, locais);
  assert.deepEqual(p.baixar.map((f) => f.ref), [2, 3, 4]);
  assert.deepEqual(p.atualizarPor.map((f) => f.ref), [1]);
  assert.deepEqual(p.apagar, [5]);
});

test("só aceita JPEG de verdade e até 300 KB", () => {
  const jpeg = new Uint8Array(200).fill(1);
  jpeg.set([0xff, 0xd8, 0xff]);
  assert.equal(jpegAceito(jpeg), true);
  const png = new Uint8Array(200).fill(1);
  png.set([0x89, 0x50, 0x4e, 0x47]);
  assert.equal(jpegAceito(png), false);
  const grande = new Uint8Array(301 * 1024);
  grande.set([0xff, 0xd8, 0xff]);
  assert.equal(jpegAceito(grande), false);
  assert.equal(jpegAceito(new Uint8Array([0xff, 0xd8, 0xff])), false);
});

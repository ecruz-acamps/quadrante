import { test } from "node:test";
import assert from "node:assert/strict";
import { ehCoordenacao, mensagemCoordenacaoEmAndamento } from "./coordenacaoEmAndamentoRegras";

test("coordenação: coordenador de qualquer setor e todo o setor COORDENADORES DA MISSÃO", () => {
  assert.equal(ehCoordenacao({ setor: "COZINHA", funcao: "COORDENADOR" }), true);
  assert.equal(ehCoordenacao({ setor: "COZINHA", funcao: "AUXILIAR" }), false);
  assert.equal(ehCoordenacao({ setor: "COORDENADORES DA MISSÃO", funcao: "INTEGRANTE" }), true);
});

test("mensagem do alerta: uma ou várias missões em andamento", () => {
  const uma = mensagemCoordenacaoEmAndamento("Dario", ["24º Sênior"]);
  assert.match(uma, /Lc 10,2/);
  assert.match(uma, /Dario já está servindo na missão 24º Sênior, que ainda está em andamento/);
  assert.match(uma, /recomendamos confiar esta coordenação a outro servo/);
  const varias = mensagemCoordenacaoEmAndamento("Dario", ["24º Sênior", "FAC", "12º Juvenil"]);
  assert.match(varias, /nas missões 24º Sênior, FAC e 12º Juvenil, que ainda estão em andamento/);
});

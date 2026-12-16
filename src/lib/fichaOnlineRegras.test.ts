import { test } from "node:test";
import assert from "node:assert/strict";
import { dadosParaNeocampista, idadeEm, textoConferencia, erroNumeroPapel, FICHA_ONLINE_LIBERADA } from "./fichaOnlineRegras";
import { fichaExemplo } from "./fichaOnlineExemplo";

const HOJE = new Date(Date.UTC(2026, 11, 11));

test("idade, Neocampista e conferência das pré-fichas", () => {
  assert.equal(idadeEm("1980-12-12", HOJE), 45);
  assert.equal(idadeEm("1980-12-11", HOJE), 46);
  assert.equal(idadeEm("1980-02-31", HOJE), null);
  const n = dadosParaNeocampista(fichaExemplo(), HOJE);
  assert.equal(n.endereco, "Rua das Flores, 12");
  assert.equal(n.idade, 46);
  assert.equal(textoConferencia({ situacao: "ENCONTRADA", nome: "Maria da Silva Souza", status: "em_contato", modalidade: "senior", mesmaModalidade: true }, "MARIA DA SILVA SOUZA").tom, "ok");
  const outra = textoConferencia({ situacao: "ENCONTRADA", nome: "Fulana", status: "aguardando", modalidade: "juvenil", mesmaModalidade: false }, "Maria");
  assert.equal(outra.tom, "alerta");
  assert.match(outra.texto, /outra modalidade.*em nome de Fulana/);
  assert.match(textoConferencia({ situacao: "NAO_ENCONTRADA" }, "Maria").texto, /sem pré-ficha/);
});

test("ficha de papel: não usa o nº de ficha online já preenchida; número livre ou não preenchido pode", () => {
  assert.equal(erroNumeroPapel(70, null), null);
  assert.equal(erroNumeroPapel(63, { status: "DISPONIVEL", nome: null }), null);
  for (const status of ["ENVIADA", "DEVOLVIDA", "CONFIRMADA"]) {
    const e = erroNumeroPapel(63, { status, nome: "Ana Souza" });
    assert.ok(e && e.includes("063") && e.includes("Ana Souza"), status);
  }
  assert.match(erroNumeroPapel(63, { status: "CONFIRMADA", nome: "Ana Souza" })!, /aprovada/);
});

test("número liberado volta a não preenchido, sem dados da pessoa", () => {
  assert.equal(FICHA_ONLINE_LIBERADA.status, "DISPONIVEL");
  assert.ok(!("contraSenha" in FICHA_ONLINE_LIBERADA));
  for (const k of ["nome", "cpf", "celular", "dados", "neocampistaId", "confirmadaEm"] as const) assert.equal(FICHA_ONLINE_LIBERADA[k], null);
});

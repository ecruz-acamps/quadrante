import { test } from "node:test";
import assert from "node:assert/strict";
import { resumirEstadoHa, type EstadoHa } from "./haEstado";

const agora = Date.parse("2026-12-14T20:00:00Z");
const base: EstadoHa = {
  atualizadoEm: "2026-12-14T19:59:40Z",
  papel: "ativo",
  papelOutro: "reserva",
  esteNome: "Servidor 1",
  outroNome: "Servidor 2",
  versao: "abcdef1234",
  versaoOutro: "abcdef1234",
  sinalOutroSeg: 12,
};

test("tudo em dia: sem avisos", () => {
  const r = resumirEstadoHa(base, agora);
  assert.deepEqual(r.avisos, []);
  assert.equal(r.este, "Servidor 1: ATIVO (este)");
  assert.equal(r.outro, "Servidor 2: reserva · último sinal há 12 s");
  assert.equal(r.versoes, "Versão: abcdef1 aqui · abcdef1 em Servidor 2");
});

test("reserva não alcançada: réplica parada", () => {
  const r = resumirEstadoHa({ ...base, papelOutro: null, sinalOutroSeg: null }, agora);
  assert.match(r.avisos.join(" "), /réplica do banco está parada/);
  assert.equal(r.outro, "Servidor 2: não alcançado");
});

test("testemunha: votos no ar e avisos", () => {
  assert.equal(resumirEstadoHa(base, agora).testemunha, null);
  const ok = resumirEstadoHa({ ...base, testemunha: { votosNoAr: 3, votosTotal: 3 } }, agora);
  assert.equal(ok.testemunha, "Troca automática pela testemunha: 3 de 3 votos no ar");
  assert.deepEqual(ok.avisos, []);
  assert.match(resumirEstadoHa({ ...base, testemunha: { votosNoAr: 2, votosTotal: 3 } }, agora).avisos.join(" "), /sem folga/);
  assert.match(resumirEstadoHa({ ...base, testemunha: { votosNoAr: 1, votosTotal: 3 } }, agora).avisos.join(" "), /Sem maioria/);
});

test("sinal velho, versões diferentes e vigia parado", () => {
  const r = resumirEstadoHa({ ...base, sinalOutroSeg: 900, versaoOutro: "1111111999", atualizadoEm: "2026-12-14T19:50:00Z" }, agora);
  assert.equal(r.avisos.length, 3);
});

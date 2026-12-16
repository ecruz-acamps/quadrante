import { test } from "node:test";
import assert from "node:assert/strict";
import {
  autorNoQuadrante, chaveDoCabecalho, chaveNucleosValida, lerAutor, lerRota, linkPublicoFicha, montarChaveNucleos, resumoDoNucleo, situacaoNucleo,
} from "./nucleosApiRegras";

test("chave: nqk_ + 40 caracteres base64url", () => {
  const c = montarChaveNucleos(new Uint8Array(30).fill(255));
  assert.equal(c.length, 44);
  assert.ok(c.startsWith("nqk_"));
  assert.ok(chaveNucleosValida(c));
  assert.equal(chaveNucleosValida("pfq_" + c.slice(4)), false);
  assert.equal(chaveNucleosValida(c.slice(0, 43)), false);
  assert.throws(() => montarChaveNucleos(new Uint8Array(10)));
  assert.equal(chaveDoCabecalho(`Bearer ${c}`), c);
  assert.equal(chaveDoCabecalho(`bearer ${c}`), c);
  assert.equal(chaveDoCabecalho(c), null);
  assert.equal(chaveDoCabecalho(null), null);
});

test("autor: nome obrigatório, decodificado e limpo", () => {
  assert.deepEqual(lerAutor(encodeURIComponent("Maria  José\n"), encodeURIComponent("maria@x.com")), { nome: "Maria José", conta: "maria@x.com" });
  assert.equal(lerAutor(null, null), null);
  assert.equal(lerAutor("a", null), null);
  assert.equal(lerAutor("%E0%A4%A", null), null); // codificação quebrada
  assert.equal(lerAutor("x".repeat(200), null)!.nome.length, 80);
  assert.equal(autorNoQuadrante({ nome: "Ana", conta: null }), "Ana (app dos núcleos)");
});

test("rotas: leitura com GET, ações com POST", () => {
  assert.deepEqual(lerRota("GET", ["status"]), { tipo: "status" });
  assert.deepEqual(lerRota("GET", ["missoes"]), { tipo: "missoes" });
  assert.deepEqual(lerRota("GET", ["missoes", "3", "nucleos", "ANGELINA", "fichas"]), { tipo: "fichas", missaoId: 3, nucleo: "ANGELINA" });
  assert.deepEqual(lerRota("GET", ["missoes", "3", "nucleos", "ANGELINA", "cartoes"]), { tipo: "cartoes", missaoId: 3, nucleo: "ANGELINA" });
  assert.deepEqual(lerRota("GET", ["missoes", "3", "nucleos", "PALHOÇA - CENTRO", "fichas", "12"]), {
    tipo: "ficha", missaoId: 3, nucleo: "PALHOÇA - CENTRO", numero: 12,
  });
  assert.deepEqual(lerRota("GET", ["missoes", "3", "nucleos", "A", "fichas", "12", "selfie"]), { tipo: "selfie", missaoId: 3, nucleo: "A", numero: 12 });
  assert.deepEqual(lerRota("POST", ["missoes", "3", "nucleos", "A", "fichas", "12", "contra-senha"]), {
    tipo: "contraSenha", missaoId: 3, nucleo: "A", numero: 12,
  });
  assert.deepEqual(lerRota("POST", ["missoes", "3", "nucleos", "A", "fichas", "12", "desistencia"]), {
    tipo: "desistencia", missaoId: 3, nucleo: "A", numero: 12,
  });
  assert.equal(lerRota("GET", ["missoes", "3", "nucleos", "A", "fichas", "12", "desistencia"]), "metodo");
  assert.equal(lerRota("POST", ["missoes", "3", "nucleos", "A", "fichas"]), "metodo");
  assert.equal(lerRota("GET", ["missoes", "x", "nucleos", "A", "fichas"]), null);
  assert.equal(lerRota("GET", ["missoes", "0", "nucleos", "A", "fichas"]), null);
  assert.equal(lerRota("GET", ["missoes", "3", "nucleos", " ", "fichas"]), null);
  assert.equal(lerRota("GET", ["missoes", "3", "nucleos", "A", "fichas", "-1"]), null);
  assert.equal(lerRota("GET", ["missoes", "3", "nucleos", "A", "fichas", "1", "outra"]), null);
  assert.equal(lerRota("GET", ["missoes", "3", "nucleos", "A", "fichas", "1", "pdf", "x"]), null);
  assert.equal(lerRota("GET", []), null);
});

test("situação como o núcleo vê", () => {
  assert.equal(situacaoNucleo({ status: "DISPONIVEL", usadaNoPapel: false, desistiu: false }), "NAO_PREENCHIDA");
  assert.equal(situacaoNucleo({ status: "DISPONIVEL", usadaNoPapel: false, desistiu: true }), "DESISTIU");
  assert.equal(situacaoNucleo({ status: "DISPONIVEL", usadaNoPapel: true, desistiu: true }), "USADA_NO_PAPEL");
  assert.equal(situacaoNucleo({ status: "ENVIADA", usadaNoPapel: false, desistiu: true }), "AGUARDANDO");
  assert.equal(situacaoNucleo({ status: "DEVOLVIDA", usadaNoPapel: false, desistiu: false }), "DEVOLVIDA");
  assert.equal(situacaoNucleo({ status: "CONFIRMADA", usadaNoPapel: false, desistiu: false }), "CONFIRMADA");
});

test("resumo do núcleo", () => {
  const r = resumoDoNucleo(["NAO_PREENCHIDA", "DESISTIU", "AGUARDANDO", "DEVOLVIDA", "CONFIRMADA", "CONFIRMADA", "USADA_NO_PAPEL"], 2);
  assert.deepEqual(r, { recebidas: 7, preenchidas: 4, aguardando: 1, devolvidas: 1, confirmadas: 2, usadasNoPapel: 1, desistencias: 2, faltam: 2 });
});

test("link público: túnel primeiro", () => {
  assert.equal(linkPublicoFicha("sen-23", "quadrante.exemplo.org", "127.0.0.1:4008", null), "https://quadrante.exemplo.org/ficha/sen-23");
  assert.equal(linkPublicoFicha("sen-23", undefined, "192.168.0.5:4008", null), "http://192.168.0.5:4008/ficha/sen-23");
  assert.equal(linkPublicoFicha("sen-23", undefined, "q.org", "https"), "https://q.org/ficha/sen-23");
});

test("PDF mostra o termo de LGPD que a pessoa aceitou", async () => {
  const { termosDaVersao } = await import("./pdfFichaOnline");
  const lgpd = (v: number | undefined) => termosDaVersao(v)[1][1];
  assert.ok(!lgpd(undefined).includes("núcleo"));
  assert.ok(!lgpd(1).includes("núcleo"));
  assert.ok(lgpd(2).includes("o núcleo que me entregou esta ficha"));
  assert.equal(termosDaVersao(1).length, 3);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  autorNoQuadrante, chaveDoCabecalho, chaveNucleosValida, conferirDados, lerAutor, lerFichaRecebida, lerNumeros, lerRota, montarChaveNucleos,
  planoNumeros,
} from "./nucleosApiRegras";

const DADOS_OK = {
  nome: "Ana Souza Lima", redeSocial: null, cep: null, endereco: "Rua A", numeroEndereco: "10", bairro: "Centro", cidade: "Angelina",
  telefoneFixo: null, celular: "48999990000", email: null, nascimento: "1990-05-01", altura: null, peso: null, sexo: "FEMININO",
  batizado: true, primeiraComunhao: false, crismado: false, casouNaIgreja: false, segundaUniao: false, pastoral: null,
  tomaRemedio: false, medicacao: null, alergiaMedicacao: null, restricaoMedica: null, vicio: null, parenteAmigo: null, quemConvidou: null,
  motivo: "Conhecer", camiseta: "M", rg: null, cpf: "52998224725", responsaveis: [], aceiteSaude: true, aceiteLgpd: true, aceiteImagem: true,
  assinatura: "Ana Souza Lima", termosVersao: 2,
};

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

test("rotas: leitura com GET, recebimento com POST", () => {
  assert.deepEqual(lerRota("GET", ["status"]), { tipo: "status" });
  assert.deepEqual(lerRota("GET", ["missoes"]), { tipo: "missoes" });
  assert.deepEqual(lerRota("POST", ["missoes", "3", "numeros"]), { tipo: "numeros", missaoId: 3 });
  assert.deepEqual(lerRota("POST", ["missoes", "3", "fichas", "12"]), { tipo: "ficha", missaoId: 3, numero: 12 });
  assert.equal(lerRota("GET", ["missoes", "3", "numeros"]), "metodo");
  assert.equal(lerRota("POST", ["status"]), "metodo");
  assert.equal(lerRota("POST", ["missoes", "x", "numeros"]), null);
  assert.equal(lerRota("POST", ["missoes", "0", "numeros"]), null);
  assert.equal(lerRota("POST", ["missoes", "3", "fichas", "-1"]), null);
  assert.equal(lerRota("POST", ["missoes", "3", "fichas", "1", "x"]), null);
  assert.deepEqual(lerRota("POST", ["missoes", "3", "migracao"]), { tipo: "migracao", missaoId: 3 });
  assert.deepEqual(lerRota("GET", ["missoes", "3", "migracao", "selfies", "7"]), { tipo: "selfieMigracao", missaoId: 3, numero: 7 });
  assert.equal(lerRota("GET", ["missoes", "3", "migracao"]), "metodo");
  assert.equal(lerRota("GET", ["missoes", "3", "migracao", "fotos", "7"]), null);
  assert.equal(lerRota("GET", ["missoes", "3", "nucleos", "A", "fichas"]), null); // rotas antigas não existem mais
  assert.equal(lerRota("GET", []), null);
});

const NUC = ["ANGELINA", "FLORIANOPOLIS"];

test("números: formato conferido", () => {
  assert.deepEqual(lerNumeros({ numeros: [{ numero: 1, nucleo: "ANGELINA", situacao: "DISPONIVEL" }] }, NUC), {
    numeros: [{ numero: 1, nucleo: "ANGELINA", situacao: "DISPONIVEL" }],
    migrada: false,
  });
  assert.deepEqual(lerNumeros({ numeros: [], migrada: true }, NUC), { numeros: [], migrada: true });
  assert.ok("erro" in lerNumeros({}, NUC));
  assert.ok("erro" in lerNumeros({ numeros: [{ numero: 0, nucleo: "ANGELINA", situacao: "DISPONIVEL" }] }, NUC));
  assert.ok("erro" in lerNumeros({ numeros: [{ numero: 1.5, nucleo: "ANGELINA", situacao: "DISPONIVEL" }] }, NUC));
  assert.ok("erro" in lerNumeros({ numeros: [{ numero: 1, nucleo: "OUTRO", situacao: "DISPONIVEL" }] }, NUC));
  assert.ok("erro" in lerNumeros({ numeros: [{ numero: 1, nucleo: "ANGELINA", situacao: "CONFIRMADA" }] }, NUC));
  const rep = { numero: 1, nucleo: "ANGELINA", situacao: "DISPONIVEL" };
  assert.ok("erro" in lerNumeros({ numeros: [rep, rep] }, NUC));
});

test("números: plano espelha o app e nunca mexe na ficha recebida", () => {
  const atuais = [
    { id: 1, numero: 1, nucleo: "ANGELINA", status: "DISPONIVEL" }, // continua igual
    { id: 2, numero: 2, nucleo: "ANGELINA", status: "DISPONIVEL" }, // foi preenchida
    { id: 3, numero: 3, nucleo: "ANGELINA", status: "ENVIADA" }, // saiu do app (excluída)
    { id: 4, numero: 4, nucleo: "ANGELINA", status: "CONFIRMADA" }, // recebida: intocável
    { id: 5, numero: 5, nucleo: "ANGELINA", status: "DISPONIVEL" }, // aprovada no app, liberada aqui (desistência)
    { id: 6, numero: 6, nucleo: "ANGELINA", status: "CONFIRMADA" }, // recebida, o app ainda não marcou o envio
    { id: 7, numero: 7, nucleo: "ANGELINA", status: "CONFIRMADA" }, // recebida e fora da lista: fica
  ];
  const p = planoNumeros(atuais, [
    { numero: 1, nucleo: "ANGELINA", situacao: "DISPONIVEL" },
    { numero: 2, nucleo: "ANGELINA", situacao: "PREENCHIDA" },
    { numero: 4, nucleo: "FLORIANOPOLIS", situacao: "APROVADA" },
    { numero: 5, nucleo: "ANGELINA", situacao: "APROVADA" },
    { numero: 6, nucleo: "ANGELINA", situacao: "PREENCHIDA" },
    { numero: 8, nucleo: "FLORIANOPOLIS", situacao: "DISPONIVEL" },
    { numero: 9, nucleo: "FLORIANOPOLIS", situacao: "APROVADA" }, // aprovada e sumiu daqui (ficha excluída)
  ]);
  assert.deepEqual(p.apagar, [3]);
  assert.deepEqual(p.atualizar, [{ id: 2, nucleo: "ANGELINA", status: "ENVIADA" }]);
  assert.deepEqual(p.criar, [
    { numero: 8, nucleo: "FLORIANOPOLIS", status: "DISPONIVEL" },
    { numero: 9, nucleo: "FLORIANOPOLIS", status: "DISPONIVEL" },
  ]);
  assert.deepEqual(p.liberadas, [5, 9]);
});

test("ficha recebida: dados e selfie conferidos", () => {
  assert.equal(typeof conferirDados(DADOS_OK), "object");
  assert.equal(conferirDados({ ...DADOS_OK, cpf: "11111111111" }), "CPF inválido.");
  assert.equal(conferirDados({ ...DADOS_OK, sexo: "X" }), "Sexo inválido.");
  assert.equal(conferirDados({ ...DADOS_OK, aceiteLgpd: false }), "Faltam os aceites dos termos.");
  assert.equal(conferirDados({ ...DADOS_OK, batizado: "sim" }), 'Campo "batizado" inválido.');
  assert.equal(conferirDados(null), "Ficha sem dados.");
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  const base = { nucleo: "ANGELINA", dados: DADOS_OK, selfie: jpeg, enviadaEm: "2026-12-16T10:00:00Z", aceiteEm: "2026-12-16T10:00:00Z", aprovadaEm: "2026-12-16T11:00:00Z" };
  const ok = lerFichaRecebida(base, NUC);
  assert.ok(!("erro" in ok));
  if (!("erro" in ok)) {
    assert.equal(ok.selfie.length, 4);
    assert.equal(ok.aprovadaEm.toISOString(), "2026-12-16T11:00:00.000Z");
    assert.equal(ok.ipEnvio, null);
  }
  assert.ok("erro" in lerFichaRecebida({ ...base, nucleo: "OUTRO" }, NUC));
  assert.ok("erro" in lerFichaRecebida({ ...base, selfie: Buffer.from("PNG!").toString("base64") }, NUC));
  assert.ok("erro" in lerFichaRecebida({ ...base, selfie: "A".repeat(500_000) }, NUC));
  assert.ok("erro" in lerFichaRecebida({ ...base, aprovadaEm: "ontem" }, NUC));
});

test("PDF mostra o termo de LGPD que a pessoa aceitou", async () => {
  const { termosDaVersao } = await import("./pdfFichaOnline");
  const lgpd = (v: number | undefined) => termosDaVersao(v)[1][1];
  assert.ok(!lgpd(undefined).includes("núcleo"));
  assert.ok(!lgpd(1).includes("núcleo"));
  assert.ok(lgpd(2).includes("o núcleo que me entregou esta ficha"));
  assert.equal(termosDaVersao(1).length, 3);
});

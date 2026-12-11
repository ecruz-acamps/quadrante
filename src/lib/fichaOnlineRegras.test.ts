import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dadosParaNeocampista, formatarContraSenha, gerarContraSenha, idadeEm, intervaloValido, mensagemConfirmacao,
  normalizarContraSenha, textoConferencia, validarFichaOnline, erroNumeroPapel, FICHA_ONLINE_LIBERADA,
} from "./fichaOnlineRegras";

const HOJE = new Date(Date.UTC(2026, 11, 11));
const BASE: Record<string, string> = {
  nome: "maria da silva souza", temRedeSocial: "Não", endereco: "Rua das Flores", numeroEndereco: "12",
  bairro: "Centro", cidade: "Palhoça", celular: "(48) 99999-1111", nascimento: "1980-05-20", altura: "1,65",
  peso: "70", sexo: "FEMININO", batizado: "on", tomaRemedio: "Não", camiseta: "M", motivo: "Quero conhecer a Deus",
  cpf: "529.982.247-25", resp1Nome: "joão souza", resp1Parentesco: "Esposo", resp1Telefone: "48 98888-2222",
  aceiteSaude: "on", aceiteLgpd: "on", aceiteImagem: "on", assinatura: "Maria da Silva Souza",
};
const validar = (extra: Record<string, string> = {}) => validarFichaOnline((k) => ({ ...BASE, ...extra })[k] ?? "", HOJE);

test("ficha completa é aceita e normaliza nome, telefones, altura e responsáveis", () => {
  const r = validar();
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.dados.nome, "Maria da Silva Souza");
  assert.equal(r.dados.cpf, "52998224725");
  assert.equal(r.dados.celular, "48999991111");
  assert.equal(r.dados.altura, 1.65);
  assert.equal(r.dados.batizado, true);
  assert.equal(r.dados.crismado, false);
  assert.deepEqual(r.dados.responsaveis.map((x) => [x.nome, x.telefone]), [["João Souza", "48988882222"]]);
  assert.equal(validar({ altura: "172" }).ok && (validar({ altura: "172" }) as { dados: { altura: number } }).dados.altura, 1.72);
});

test("campos obrigatórios, termos e assinatura", () => {
  const r = validar({ nome: "Maria", cpf: "111.111.111-11", aceiteLgpd: "", assinatura: "Outra Pessoa", resp1Nome: "", resp1Parentesco: "", resp1Telefone: "", camiseta: "" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  for (const c of ["nome", "cpf", "aceiteLgpd", "assinatura", "resp1Nome", "camiseta"]) assert.ok(r.erros[c], `faltou erro em ${c}`);
  // assinatura sem acento e com maiúsculas diferentes vale
  assert.ok(validar({ assinatura: "MARIA DA SILVA SOUZA" }).ok);
  // toma remédio: precisa dizer quais
  const rem = validar({ tomaRemedio: "Sim" });
  assert.ok(!rem.ok && rem.erros.medicacao);
  assert.ok(validar({ tomaRemedio: "Sim", medNoite: "Losartana 50mg - 1" }).ok);
  // rede social marcada sem perfil
  const rede = validar({ temRedeSocial: "Sim" });
  assert.ok(!rede.ok && rede.erros.redeSocial);
});

test("idade, Neocampista e conferência das pré-fichas", () => {
  assert.equal(idadeEm("1980-12-12", HOJE), 45);
  assert.equal(idadeEm("1980-12-11", HOJE), 46);
  assert.equal(idadeEm("1980-02-31", HOJE), null);
  const r = validar();
  assert.ok(r.ok);
  if (!r.ok) return;
  const n = dadosParaNeocampista(r.dados, HOJE);
  assert.equal(n.endereco, "Rua das Flores, 12");
  assert.equal(n.idade, 46);
  assert.equal(textoConferencia({ situacao: "ENCONTRADA", nome: "Maria da Silva Souza", status: "em_contato", modalidade: "senior", mesmaModalidade: true }, "MARIA DA SILVA SOUZA").tom, "ok");
  const outra = textoConferencia({ situacao: "ENCONTRADA", nome: "Fulana", status: "aguardando", modalidade: "juvenil", mesmaModalidade: false }, "Maria");
  assert.equal(outra.tom, "alerta");
  assert.match(outra.texto, /outra modalidade.*em nome de Fulana/);
  assert.match(textoConferencia({ situacao: "NAO_ENCONTRADA" }, "Maria").texto, /sem pré-ficha/);
});

test("contra-senha: 8 caracteres sem ambíguos; digitação com hífen, espaço e minúsculas", () => {
  let i = 0;
  const s = gerarContraSenha(() => i++ % 31);
  assert.equal(s.length, 8);
  assert.doesNotMatch(s, /[01OIL]/);
  assert.equal(formatarContraSenha("ABCD2345"), "ABCD-2345");
  assert.equal(normalizarContraSenha(" abcd-2345 "), "ABCD2345");
  assert.equal(intervaloValido(1, 40), null);
  assert.ok(intervaloValido(10, 5));
  assert.ok(intervaloValido(1, 1000));
});

test("mensagem de confirmação se identifica e usa o primeiro nome", () => {
  const m = mensagemConfirmacao("Maria da Silva", "25º Acampamento Sênior");
  assert.match(m, /^Paz e bem, Maria!/);
  assert.match(m, /Acampamento São Padre Pio/);
  assert.match(m, /confirmamos a sua inscrição no \*25º Acampamento Sênior\*/);
});

test("CEP é opcional; quando vem, precisa ter 8 números", () => {
  const sem = validar();
  assert.ok(sem.ok && sem.dados.cep === null);
  const com = validar({ cep: "88130-625" });
  assert.ok(com.ok && com.dados.cep === "88130625");
  const ruim = validar({ cep: "8813-06" });
  assert.ok(!ruim.ok && ruim.erros.cep);
});

test("ficha de papel: não usa o nº de ficha online já preenchida; número livre ou não preenchido pode", () => {
  assert.equal(erroNumeroPapel(70, null), null);
  assert.equal(erroNumeroPapel(63, { status: "DISPONIVEL", nome: null }), null);
  for (const status of ["ENVIADA", "DEVOLVIDA", "CONFIRMADA"]) {
    const e = erroNumeroPapel(63, { status, nome: "Ana Souza" });
    assert.ok(e && e.includes("063") && e.includes("Ana Souza"), status);
  }
  assert.match(erroNumeroPapel(63, { status: "CONFIRMADA", nome: "Ana Souza" })!, /confirmada/);
});

test("número liberado volta a não preenchido, sem dados da pessoa e sem mexer na contra-senha", () => {
  assert.equal(FICHA_ONLINE_LIBERADA.status, "DISPONIVEL");
  assert.ok(!("contraSenha" in FICHA_ONLINE_LIBERADA));
  for (const k of ["nome", "cpf", "celular", "dados", "neocampistaId", "confirmadaEm"] as const) assert.equal(FICHA_ONLINE_LIBERADA[k], null);
});

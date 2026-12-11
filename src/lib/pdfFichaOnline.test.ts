import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { gerarPdfFichaOnline, quebrarLinhas, textoPdf } from "./pdfFichaOnline";
import { validarFichaOnline } from "./fichaOnlineRegras";

const BASE: Record<string, string> = {
  nome: "maria da conceição souza", temRedeSocial: "Não", endereco: "Rua das Flores", numeroEndereco: "12", cep: "88130625",
  bairro: "Centro", cidade: "Palhoça", celular: "(48) 99999-1111", nascimento: "1950-05-20", altura: "1,65",
  peso: "70", sexo: "FEMININO", batizado: "on", tomaRemedio: "Sim", medManha: "Losartana 50mg - 1 comprimido 💊", camiseta: "M",
  motivo: "Quero conhecer a Deus. ".repeat(60), cpf: "529.982.247-25", resp1Nome: "joão souza", resp1Parentesco: "Esposo",
  resp1Telefone: "48 98888-2222", aceiteSaude: "on", aceiteLgpd: "on", aceiteImagem: "on", assinatura: "Maria da Conceição Souza",
};

test("textoPdf mantém acentos e troca o que a fonte do PDF não tem", () => {
  assert.equal(textoPdf("Conceição — ação “ok” 💊"), 'Conceição - ação "ok" ?');
});

test("quebrarLinhas respeita a largura e corta palavra gigante", () => {
  const medir = (s: string) => s.length;
  assert.deepEqual(quebrarLinhas("um dois três quatro", 9, medir), ["um dois", "três", "quatro"]);
  assert.deepEqual(quebrarLinhas("abcdefghij", 4, medir), ["abcd", "efgh", "ij"]);
  assert.deepEqual(quebrarLinhas("a\nb", 10, medir), ["a", "b"]);
});

test("gerarPdfFichaOnline: PDF válido, quebra páginas com texto longo e não cai com selfie inválida", async () => {
  const v = validarFichaOnline((k) => BASE[k] ?? "", new Date(Date.UTC(2026, 11, 11)));
  assert.ok(v.ok);
  if (!v.ok) return;
  const pdf = await gerarPdfFichaOnline({
    numero: 63, missaoNome: "30º Acampamento", nucleo: "ANGELINA", dados: v.dados, selfie: Uint8Array.from([0xff, 0xd8, 0xff, 1, 2]),
    enviadaEm: new Date(), aceiteEm: new Date(), ipEnvio: "10.0.0.1", confirmadaEm: new Date(), confirmadaPor: "Secretaria",
  });
  assert.equal(Buffer.from(pdf.subarray(0, 5)).toString(), "%PDF-");
  const doc = await PDFDocument.load(pdf);
  assert.ok(doc.getPageCount() >= 2, `páginas: ${doc.getPageCount()}`);
  assert.match(doc.getTitle() ?? "", /063 - Maria da Conceição Souza/);
});

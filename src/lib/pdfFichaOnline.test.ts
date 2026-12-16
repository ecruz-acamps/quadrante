import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { gerarPdfFichaOnline, quebrarLinhas, textoPdf } from "./pdfFichaOnline";
import { fichaExemplo } from "./fichaOnlineExemplo";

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
  const dados = fichaExemplo({
    nome: "Maria da Conceição Souza", assinatura: "Maria da Conceição Souza", nascimento: "1950-05-20", tomaRemedio: true,
    medicacao: { jejum: "", manha: "Losartana 50mg - 1 comprimido 💊", meioDia: "", noite: "" }, motivo: "Quero conhecer a Deus. ".repeat(60),
  });
  const pdf = await gerarPdfFichaOnline({
    numero: 63, missaoNome: "30º Acampamento", nucleo: "ANGELINA", dados, selfie: Uint8Array.from([0xff, 0xd8, 0xff, 1, 2]),
    enviadaEm: new Date(), aceiteEm: new Date(), ipEnvio: "10.0.0.1", confirmadaEm: new Date(), confirmadaPor: "Secretaria",
  });
  assert.equal(Buffer.from(pdf.subarray(0, 5)).toString(), "%PDF-");
  const doc = await PDFDocument.load(pdf);
  assert.ok(doc.getPageCount() >= 2, `páginas: ${doc.getPageCount()}`);
  assert.match(doc.getTitle() ?? "", /063 - Maria da Conceição Souza/);
});

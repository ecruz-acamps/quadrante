import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { nomeArquivoTribos, planilhaTribos } from "./exportarTribos";

async function reler(wb: ExcelJS.Workbook) {
  const lido = new ExcelJS.Workbook();
  await lido.xlsx.load((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  return lido;
}

test("uma folha por tribo com campistas, na cor da tribo; lista em ordem alfabética com telefone formatado", async () => {
  const wb = await reler(
    planilhaTribos("23º Acampamento Sênior", [
      { nome: "TRIBO AZUL", campistas: [
        { numero: 31, nome: "Bruno Alves", celular: "48988451022" },
        { numero: 7, nome: "Ana Costa", celular: "(48) 9 9123-4567" },
        { numero: 27, nome: "Felipe Rocha", celular: null },
      ] },
      { nome: "TRIBO VERDE", campistas: [{ numero: 3, nome: "Élida Lima", celular: "4832221100" }] },
      { nome: "TRIBO ROXA", campistas: [] },
    ]),
  );
  assert.deepEqual(wb.worksheets.map((w) => w.name), ["AZUL", "VERDE"]); // tribo vazia não gera folha
  const azul = wb.getWorksheet("AZUL")!;
  assert.equal(azul.getCell("A1").value, "TRIBO AZUL");
  assert.equal(azul.getCell("A2").value, "23º Acampamento Sênior · 3 campistas");
  assert.deepEqual(azul.getRow(3).values, [, "Nº", "NOME", "TELEFONE"]);
  const linhas = [4, 5, 6].map((r) => (azul.getRow(r).values as unknown[]).slice(1));
  assert.deepEqual(linhas, [
    [7, "Ana Costa", "(48) 99123-4567"],
    [31, "Bruno Alves", "(48) 98845-1022"],
    [27, "Felipe Rocha", ""],
  ]);
  assert.equal(azul.properties.tabColor?.argb, "FF034CAB");
  assert.equal(azul.pageSetup.fitToPage, true);
  assert.equal(wb.getWorksheet("VERDE")!.getCell("C4").value, "(48) 3222-1100");
});

test("líderes vão logo abaixo do título, antes da lista; tribo só com líderes também gera folha", async () => {
  const wb = await reler(
    planilhaTribos("M", [
      { nome: "TRIBO AZUL", campistas: [{ numero: 7, nome: "Ana Costa", celular: null }], lideres: [
        { nome: "Zé Líder", celular: "48988451022" },
        { nome: "Bia Líder", celular: null },
      ] },
      { nome: "TRIBO VERDE", campistas: [], lideres: [{ nome: "Caio", celular: null }] },
    ]),
  );
  const azul = wb.getWorksheet("AZUL")!;
  assert.equal(azul.getCell("A2").value, "M · 1 campista · 2 líderes");
  assert.deepEqual((azul.getRow(3).values as unknown[]).slice(1), ["LÍDERES", "Bia Líder", ""]);
  assert.deepEqual((azul.getRow(4).values as unknown[]).slice(1), ["", "Zé Líder", "(48) 98845-1022"]);
  assert.deepEqual((azul.getRow(6).values as unknown[]).slice(1), ["Nº", "NOME", "TELEFONE"]);
  assert.deepEqual((azul.getRow(7).values as unknown[]).slice(1), [7, "Ana Costa", ""]);
  assert.equal((azul.views[0] as { ySplit?: number }).ySplit, 6);
  assert.deepEqual((wb.getWorksheet("VERDE")!.getRow(3).values as unknown[]).slice(1), ["LÍDER", "Caio", ""]);
});

test("sem campistas em nenhuma tribo: uma folha com aviso; nome do arquivo sem acentos", async () => {
  const wb = await reler(planilhaTribos("M", [{ nome: "TRIBO AZUL", campistas: [] }]));
  assert.equal(wb.worksheets.length, 1);
  assert.match(String(wb.worksheets[0].getCell("A1").value), /nenhuma tribo/);
  assert.equal(nomeArquivoTribos("23º Acampamento Sênior"), "tribos-23-acampamento-senior.xlsx");
});

test("título da tribo amarela usa texto escuro; as demais, branco", async () => {
  const { corDoTexto } = await import("./exportarTribos");
  const { COR_TRIBO_HEX } = await import("./constants");
  assert.equal(corDoTexto(COR_TRIBO_HEX["TRIBO AMARELA"]), "FF1F2A37");
  for (const t of ["TRIBO AZUL", "TRIBO VERMELHA", "TRIBO PRETA", "TRIBO MARROM", "TRIBO ROXA"]) assert.equal(corDoTexto(COR_TRIBO_HEX[t]), "FFFFFFFF", t);
});

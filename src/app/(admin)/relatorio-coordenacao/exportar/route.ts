import ExcelJS from "exceljs";
import { requireUser } from "@/lib/auth";
import { rotuloFuncao, type LinhaRelatorio } from "@/lib/relatorioCoordenacao";
import { carregarRelatorioCoordenacao, filtrosDe } from "@/lib/relatorioCoordenacaoDados";

// Excel do relatório de coordenação: folha "Coordenação da missão" e folha "Coordenação de setores",
// uma linha por vez (pessoa, missão, setor, função), com os mesmos filtros da tela
export async function GET(req: Request) {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") return new Response("Sem acesso.", { status: 403 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const r = await carregarRelatorioCoordenacao(filtrosDe(sp));

  const wb = new ExcelJS.Workbook();
  const folha = (nome: string, linhas: LinhaRelatorio[]) => {
    const ws = wb.addWorksheet(nome);
    ws.columns = [
      { header: "NOME", width: 36 },
      { header: "VEZES (TOTAL)", width: 14 },
      { header: "MISSÃO", width: 28 },
      { header: "SETOR", width: 26 },
      { header: "FUNÇÃO", width: 14 },
    ];
    ws.getRow(1).font = { bold: true };
    for (const l of linhas) for (const v of l.vezes) ws.addRow([l.nome, l.total, v.missaoNome, v.setor, rotuloFuncao(v.funcao)]);
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 5 } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  folha("Coordenação da missão", r.missao);
  folha("Coordenação de setores", r.setores);
  return new Response(new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="relatorio-coordenacao.xlsx"',
    },
  });
}

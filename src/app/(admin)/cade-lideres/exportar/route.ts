import ExcelJS from "exceljs";
import { requireUser, getMissaoAtiva } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_POS_ENCONTROS, SETORES_INDICACAO, corDaTribo, lerSetores, nomeComunidade } from "@/lib/cadeLideres";

// Cade dos líderes da missão ativa em Excel: uma aba por tribo, no formato do modelo em papel
export async function GET() {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") return new Response("Sem permissão.", { status: 403 });
  const missao = await getMissaoAtiva();
  if (!missao) return new Response("Nenhuma missão ativa.", { status: 400 });

  const tribos = await db.tribo.findMany({
    where: { missaoId: missao.id },
    orderBy: { nome: "asc" },
    select: {
      nome: true,
      lideres: { select: { servo: { select: { pessoa: { select: { nome: true } } } } } },
      neocampistas: { orderBy: { nome: "asc" }, select: { nome: true, nucleo: true, celular: true, avaliacaoLider: true } },
    },
  });

  const wb = new ExcelJS.Workbook();
  const usados = new Set<string>();
  for (const t of tribos) {
    // nome da aba: até 31 caracteres, sem os proibidos no Excel e sem repetir (duas tribos com a mesma cor)
    const base = corDaTribo(t.nome).replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 28) || "Tribo";
    let nomeAba = base;
    for (let i = 2; usados.has(nomeAba.toLowerCase()); i++) nomeAba = `${base} ${i}`;
    usados.add(nomeAba.toLowerCase());
    const ws = wb.addWorksheet(nomeAba);
    ws.addRow([`${missao.nome} · Tribo ${corDaTribo(t.nome)}`]).font = { bold: true };
    ws.addRow([`Líderes: ${t.lideres.map((l) => l.servo.pessoa.nome).join(", ")}`]);
    ws.addRow([]);
    const cab = ws.addRow(["CAMPISTA", "NÚCLEO", "CELULAR", `PÓS-ENCONTROS (de ${MAX_POS_ENCONTROS})`, "COMUNIDADE", ...SETORES_INDICACAO.map((s) => s.toUpperCase()), "OBSERVAÇÃO"]);
    cab.font = { bold: true };
    for (const n of t.neocampistas) {
      const a = n.avaliacaoLider;
      const setores = lerSetores(a?.setores);
      ws.addRow([n.nome, n.nucleo, n.celular ?? "", a?.posEncontros ?? "", nomeComunidade(a?.comunidade) ?? "", ...SETORES_INDICACAO.map((s) => (setores.includes(s) ? "X" : "")), a?.observacao ?? ""]);
    }
    ws.getColumn(1).width = 34;
    ws.getColumn(2).width = 18;
    ws.getColumn(3).width = 16;
    ws.getColumn(4).width = 14;
    ws.getColumn(5).width = 12;
    for (let i = 0; i < SETORES_INDICACAO.length; i++) ws.getColumn(6 + i).width = 6;
    ws.getColumn(6 + SETORES_INDICACAO.length).width = 40;
  }
  if (!tribos.length) wb.addWorksheet("Sem tribos");

  const arquivo = missao.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="cade-lideres-${arquivo || missao.id}.xlsx"`,
    },
  });
}

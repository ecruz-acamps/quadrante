import ExcelJS from "exceljs";
import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { corDaTribo } from "@/lib/fichaArquivos";
import { ordenarEtiquetas } from "@/lib/etiquetasCamisetas";

// Planilha das etiquetas (Nome | Camiseta | Tribo | Nº), na mesma ordem da folha de etiquetas: para quem prefere
// imprimir pela mala direta do Word ou pelo programa da Pimaco.
export async function GET(req: Request) {
  await requireUser();
  const missao = await getMissaoAtiva();
  if (!missao) return new Response("Nenhuma missão ativa.", { status: 400 });
  const tribo = new URL(req.url).searchParams.get("tribo") ?? "";

  const [tribos, fichas] = await Promise.all([
    db.tribo.findMany({ where: { missaoId: missao.id }, orderBy: { nome: "asc" }, select: { nome: true } }),
    db.neocampista.findMany({
      where: { missaoId: missao.id, ...(tribo === "sem" ? { triboId: null } : /^\d+$/.test(tribo) ? { triboId: Number(tribo) } : {}) },
      select: { numero: true, nome: true, camiseta: true, tribo: { select: { nome: true } } },
    }),
  ]);
  const itens = ordenarEtiquetas(
    fichas.map((f) => ({ ...f, tribo: f.tribo?.nome ?? null })),
    tribos.map((t) => t.nome),
  );

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Etiquetas", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "NOME", key: "nome", width: 42 },
    { header: "CAMISETA", key: "camiseta", width: 11 },
    { header: "TRIBO", key: "tribo", width: 16 },
    { header: "Nº", key: "numero", width: 7 },
  ];
  ws.getRow(1).font = { bold: true };
  for (const i of itens) ws.addRow({ nome: i.nome, camiseta: i.camiseta ?? "", tribo: i.tribo ? corDaTribo(i.tribo) : "SEM TRIBO", numero: i.numero });

  const slug = missao.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const buffer = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buffer as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="etiquetas-camisetas-${slug || "missao"}.xlsx"`,
    },
  });
}

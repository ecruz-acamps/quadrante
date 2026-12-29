import ExcelJS from "exceljs";
import { requireUser, getMissaoAtiva } from "@/lib/auth";
import { db } from "@/lib/db";
import { lerRespostas } from "@/lib/servirRespostas";
import { PUBLICOS, setorVisivel } from "@/lib/kdRegras";

// respostas do KD da missão ativa em Excel, sem nome: uma aba por KD (servos e líderes), uma coluna por pergunta.
// As linhas vão por setor e não pela ordem de chegada, para a hora do envio não ajudar a descobrir quem respondeu.
export async function GET() {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER" && usuario.role !== "ADMIN") return new Response("Sem permissão.", { status: 403 });
  const missao = await getMissaoAtiva();
  if (!missao) return new Response("Nenhuma missão ativa.", { status: 400 });

  const [perguntas, respostas] = await Promise.all([
    db.kdPergunta.findMany({ where: { missaoId: missao.id }, orderBy: [{ ordem: "asc" }, { id: "asc" }] }),
    db.kdResposta.findMany({ where: { missaoId: missao.id }, select: { publico: true, setor: true, respostas: true } }),
  ]);

  const wb = new ExcelJS.Workbook();
  for (const pub of PUBLICOS) {
    const doPublico = respostas.filter((r) => r.publico === pub.valor);
    const ids = new Set(doPublico.flatMap((r) => lerRespostas(r.respostas).map((x) => x.perguntaId)));
    const colunas = perguntas.filter((p) => p.publico === pub.valor && (p.ativa || ids.has(p.id)));
    const qtd = new Map<string, number>();
    for (const r of doPublico) qtd.set(r.setor, (qtd.get(r.setor) ?? 0) + 1);
    const linhas = doPublico
      .map((r) => {
        const rs = lerRespostas(r.respostas);
        return [
          setorVisivel(r.setor, qtd),
          ...colunas.map((p) => {
            const v = rs.find((x) => x.perguntaId === p.id)?.valor;
            return Array.isArray(v) ? v.join(", ") : (v ?? "");
          }),
        ];
      })
      .sort((a, b) => a.join("\u0000").localeCompare(b.join("\u0000")));
    const ws = wb.addWorksheet(pub.nome);
    ws.addRow(["SETOR", ...colunas.map((p) => p.titulo)]);
    ws.getRow(1).font = { bold: true };
    for (const l of linhas) ws.addRow(l);
    ws.columns.forEach((col) => (col.width = 28));
  }

  const arquivo = missao.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="kd-${arquivo || missao.id}.xlsx"`,
    },
  });
}

import { ordenarSetores } from "@/lib/constants";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { acessoRegistros } from "@/lib/autorizacao";
import { atualizarServo } from "@/lib/actions";
import ServoForm from "../ServoForm";
import ServoFormClient from "../ServoFormClient";
import { notFound } from "next/navigation";
import { missoesEmAndamentoDe } from "@/lib/coordenacaoEmAndamento";
import { ehCoordenacao, mensagemCoordenacaoEmAndamento } from "@/lib/coordenacaoEmAndamentoRegras";

export default async function EditarServoPage({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireUser();
  const { id } = await params;
  if (!(await acessoRegistros(usuario, ["servo", Number(id)]))) notFound();
  const servo = await db.servo.findUnique({ where: { id: Number(id) }, include: { pessoa: true } });
  if (!servo) notFound();
  const setores = await ordenarSetores(await db.setor.findMany({ orderBy: { nome: "asc" } }));
  const emAndamento = ehCoordenacao(servo) ? (await missoesEmAndamentoDe([servo.pessoaId], servo.missaoId)).get(servo.pessoaId) : undefined;

  return (
    <div className="max-w-3xl">
      <h1 className="page-title mb-6">Editar servo</h1>
      {emAndamento && (
        <p role="alert" className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          🙏 {mensagemCoordenacaoEmAndamento(servo.pessoa.nome, emAndamento)}
        </p>
      )}
      <ServoFormClient action={atualizarServo} pessoaNome={servo.pessoa.nome}>
        <input type="hidden" name="id" value={servo.id} />
        <ServoForm servo={servo} pessoa={servo.pessoa} setores={setores} />
      </ServoFormClient>
    </div>
  );
}

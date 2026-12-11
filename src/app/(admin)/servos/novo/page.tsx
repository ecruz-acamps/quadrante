import { ordenarSetores } from "@/lib/constants";
import { getMissaoAtiva, requireUser } from "@/lib/auth";
import { criarServo } from "@/lib/actions";
import { db } from "@/lib/db";
import ServoForm from "../ServoForm";
import ServoFormClient from "../ServoFormClient";
import { setorPermiteNovoServo } from "@/lib/novoServo";

export default async function NovoServoPage() {
  await requireUser();
  const missao = await getMissaoAtiva();
  if (!missao) return <p>Nenhuma missão ativa.</p>;
  // pessoa nova direto no quadrante: só padres (DIRETOR ESPIRITUAL) e pregador (CONDUÇÃO/PREGADOR)
  const setores = ordenarSetores(await db.setor.findMany({ orderBy: { nome: "asc" } })).filter((s) => setorPermiteNovoServo(s.nome));

  return (
    <div className="max-w-3xl">
      <h1 className="page-title mb-2">Novo servo — padres e pregador</h1>
      <p className="mb-6 text-sm text-[var(--ink-soft)]/80">
        Aqui só entram os <strong>padres</strong> (DIRETOR ESPIRITUAL) e o <strong>pregador</strong> (CONDUÇÃO/PREGADOR). Os demais servos
        entram pelo <strong>Adicionar servo</strong> de cada setor, escolhendo quem já está cadastrado, ou pela{" "}
        <strong>Inscrição de servos</strong>.
      </p>
      {!setores.length && (
        <p className="mb-6 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Os setores DIRETOR ESPIRITUAL e CONDUÇÃO/PREGADOR não estão cadastrados no sistema, então não há onde incluir padres e pregador.
        </p>
      )}
      <ServoFormClient action={criarServo} pessoaNome="Este servo">
        <input type="hidden" name="missaoId" value={missao.id} />
        <ServoForm missaoId={missao.id} setores={setores} />
      </ServoFormClient>
    </div>
  );
}

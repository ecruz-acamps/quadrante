import { db } from "@/lib/db";
import { perguntasAdmin } from "@/lib/kdDb";
import { ativarPerguntaKd, moverPerguntaKd, salvarPerguntaKd } from "@/lib/actionsKd";
import type { Publico } from "@/lib/kdRegras";
import EditorPerguntas from "../configuracoes/perguntas-servir/EditorPerguntas";

// editor das perguntas de um KD: do modelo (missaoId nulo, em Configurações) ou de uma missão
export default async function EditorKd({ missaoId, publico }: { missaoId: number | null; publico: Publico }) {
  const perguntas = await perguntasAdmin(db, missaoId, publico);
  return (
    <EditorPerguntas
      key={`${missaoId ?? "modelo"}-${publico}`}
      perguntas={perguntas}
      acoes={{
        salvar: salvarPerguntaKd.bind(null, missaoId, publico),
        mover: moverPerguntaKd.bind(null, missaoId, publico),
        ativar: ativarPerguntaKd.bind(null, missaoId, publico),
      }}
    />
  );
}

import { db } from "@/lib/db";
import { perguntasAdmin } from "@/lib/kdDb";
import { PUBLICO } from "@/lib/kdRegras";
import { ativarPerguntaKd, moverPerguntaKd, salvarPerguntaKd } from "@/lib/actionsKd";
import EditorPerguntas from "../configuracoes/perguntas-servir/EditorPerguntas";

// editor das perguntas do Cadezão: do modelo (missaoId nulo, em Configurações) ou de uma missão
export default async function EditorKd({ missaoId }: { missaoId: number | null }) {
  const publico = PUBLICO;
  const perguntas = await perguntasAdmin(db, missaoId, publico);
  return (
    <EditorPerguntas
      key={missaoId ?? "modelo"}
      perguntas={perguntas}
      acoes={{
        salvar: salvarPerguntaKd.bind(null, missaoId, publico),
        mover: moverPerguntaKd.bind(null, missaoId, publico),
        ativar: ativarPerguntaKd.bind(null, missaoId, publico),
      }}
    />
  );
}

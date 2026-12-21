import FotoPessoa from "../FotoPessoa";
import { requireCoordenador } from "@/lib/auth";
import { db } from "@/lib/db";
import StatusServoButtons from "./StatusServoButtons";
import Link from "next/link";
import ChamarButton from "../ChamarButton";
import { avisoChamado, linkWhatsapp, mensagensChamado } from "@/lib/chamado";
import CamisetaSelect from "./CamisetaSelect";
import { compararServos } from "@/lib/ordemServos";

export default async function MeuSetorPage() {
  const { setor, missao } = await requireCoordenador();

  if (!setor || !missao) {
    return (
      <div className="max-w-2xl">
        <h1 className="page-title mb-4">Meu setor</h1>
        <p className="text-sm text-[var(--ink-soft)]/70">
          Seu acesso ainda não está completo. Peça ao administrador para definir o seu setor e a sua missão.
        </p>
      </div>
    );
  }

  const servos = await servosDoSetor(missao.id, setor);
  servos.sort(compararServos); // a mesma ordem do Quadrante de Servos (função; quem deu "Sim" por nome; depois as setas)
  const vaoServir = servos.filter((s) => s.status === "ATIVO");
  const naoVao = servos.filter((s) => s.status !== "ATIVO");

  return (
    <div className="max-w-4xl">
      <h1 className="page-title mb-1">Meu setor</h1>
      <p className="mb-6 text-sm text-[var(--ink-soft)]/70">
        {setor} · {missao.nome} · {vaoServir.length} {vaoServir.length === 1 ? "servo" : "servos"}
      </p>

      {servos.length === 0 ? (
        <p className="text-sm text-[var(--ink-soft)]/60">Nenhum servo neste setor ainda.</p>
      ) : (
        <>
          {vaoServir.length > 0 ? (
            <TabelaServos lista={vaoServir} missaoNome={missao.nome} />
          ) : (
            <p className="text-sm text-[var(--ink-soft)]/60">Ninguém na lista: todos deste setor estão em &quot;Não vão servir&quot;.</p>
          )}
          {naoVao.length > 0 && (
            // quem recebeu "Não" ou "Desistiu" (com justificativa) sai da lista; fica aqui, fechado, para desfazer um engano
            <details className="mt-6">
              <summary className="cursor-pointer text-sm text-[var(--ink-soft)]/80 hover:text-[var(--ink)]">
                Não vão servir ({naoVao.length})
              </summary>
              <div className="mt-3">
                <TabelaServos lista={naoVao} missaoNome={missao.nome} />
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}

type ServoDaLista = Awaited<ReturnType<typeof servosDoSetor>>[number];
function servosDoSetor(missaoId: number, setor: string) {
  return db.servo.findMany({
    where: { missaoId, setor },
    include: { pessoa: { include: { foto: { select: { versao: true } } } } },
  });
}

function TabelaServos({ lista, missaoNome }: { lista: ServoDaLista[]; missaoNome: string }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="qd-thead">
          <tr>
            <th className="text-left px-4 py-2">Nome</th>
            <th className="text-left px-4 py-2">Função</th>
            <th className="text-left px-4 py-2">Celular</th>
            <th className="text-left px-4 py-2">Camiseta</th>
            <th className="text-left px-4 py-2">Vai servir?</th>
            <th className="px-4 py-2"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          {lista.map((s) => (
            <tr key={s.id}>
              <td className="px-4 py-2">
                <span className="flex items-center gap-2.5">
                <FotoPessoa pessoaId={s.pessoaId} nome={s.pessoa.nome} versao={s.pessoa.foto?.versao} tamanho={36} />
                <Link href={`/meu-setor/historico/${s.id}`} className="font-medium text-[var(--ink)] hover:text-[var(--sky)] hover:underline">
                  <span className={avisoChamado(s.pessoa.nome) ? "!text-red-600 font-bold" : undefined}>{s.pessoa.nome}</span>
                </Link>
                </span>
              </td>
              <td className="px-4 py-2">{s.funcao}</td>
              <td className="px-4 py-2">
                {linkWhatsapp(s.pessoa.celular, mensagensChamado({ nome: s.pessoa.nome, missaoNome: missaoNome, setor: s.setor })[0]) ? (
                  <a
                    href={linkWhatsapp(s.pessoa.celular, mensagensChamado({ nome: s.pessoa.nome, missaoNome: missaoNome, setor: s.setor })[0])!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[var(--sky)] hover:underline"
                    title="Abrir conversa no WhatsApp"
                  >
                    {s.pessoa.celular}
                  </a>
                ) : (
                  s.pessoa.celular ?? "—"
                )}
              </td>
              <td className="px-4 py-2"><CamisetaSelect servoId={s.id} camiseta={s.camiseta} /></td>
              <td className="px-4 py-2">
                <StatusServoButtons
                  servoId={s.id}
                  status={s.status}
                  confirmado={s.confirmado}
                  motivo={s.status === "DESISTIU" ? s.motivoDesistiu : s.status === "RECUSOU" ? s.motivoRecusou : null}
                />
              </td>
              <td className="px-4 py-2 text-right">
                <ChamarButton nome={s.pessoa.nome} missaoNome={missaoNome} setor={s.setor} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

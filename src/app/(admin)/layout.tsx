import { requireQualquerUsuario, getMissaoAtiva, getMissoesPermitidas, getContextoCoordenador } from "@/lib/auth";
import { SETOR_EVANGELIZACAO, ROTAS_SERVO_SECRETARIA } from "@/lib/coordenador";
import { logoutAction, selecionarMissao } from "@/lib/actions";
import { db } from "@/lib/db";
import { quantidadeDisponivel } from "@/lib/atualizacaoSistema";
import AdminShell from "./AdminShell";

const NAV = [
  ["/", "Início", false],
  ["/servos", "Quadrante de Servos", false],
  ["/candidatos", "Inscrição de servos", false],
  ["/formacao", "Formação", false],
  ["/cerco-dashboard", "Cerco de Jericó", false],
  ["/camisetas", "Camisetas", false],
  ["/camisetas-neocampistas", "Camisetas Neocampistas", false],
  ["/setores", "Por Setor", false],
  ["/cidades", "Por Cidade", false],
  ["/fichas", "Fichas (Neocampistas)", false],
  ["/tribos", "Tribos", false],
  ["/evangelizacao", "Evangelização", false],
  ["/financeiro", "Financeiro", false],
  ["/registros", "Não / Desistências / Faltas", false],
  ["/pessoas", "Pessoas", false],
  ["/geladeira", "Geladeira", false],
  ["/nunca-serviram", "Nunca serviram", false],
  ["/cadezao", "Cadezão", false],
  ["/cade-lideres", "Cade dos líderes", false],
  ["/relatorio-coordenacao", "Relatório de coordenação", true],
  ["/assistente", "Assistente (IA)", true],
  ["/cruzamentos", "Cruzamentos", false],
  ["/estatisticas", "Estatísticas", true],
  ["/duplicatas", "Possíveis Duplicatas", true],
  ["/duplicatas-telefone", "Duplicatas por Telefone", true],
  ["/configuracoes", "Configurações", true],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireQualquerUsuario();
  if (user.role === "COORDENADOR") {
    const { missao: missaoCoord } = await getContextoCoordenador(user);
    return (
      <AdminShell
        nav={
          user.setor === SETOR_EVANGELIZACAO
            ? [["/meu-setor", "Meu setor", false], ["/evangelizacao", "Evangelização", false]]
            : [["/meu-setor", "Meu setor", false]]
        }
        userNome={user.nome}
        missaoNome={missaoCoord?.nome ?? null}
        missaoId={missaoCoord?.id ?? null}
        mostrarSeletor={false}
        missoes={[]}
        selecionarMissaoAction={selecionarMissao}
        logoutAction={logoutAction}
      >
        {children}
      </AdminShell>
    );
  }
  const missao = await getMissaoAtiva();
  const isSuper = user.role === "SUPER";
  const missoes = isSuper
    ? await db.missao.findMany()
    : await getMissoesPermitidas(user.id);
  const mostrarSeletor = missoes.length > 1;
  // só o SUPER atualiza o sistema; o selo some quando a versão nova entra no ar
  const atualizacoes = isSuper ? quantidadeDisponivel() : 0;
  const selos = atualizacoes
    ? { "/configuracoes": { quantidade: atualizacoes, titulo: "Nova versão do sistema disponível" } }
    : undefined;
  const nav =
    user.role === "SERVO_SECRETARIA"
      ? ROTAS_SERVO_SECRETARIA.map(([href, rotulo]) => [href, rotulo, false] as const)
      : NAV.filter(([, , superOnly]) => !superOnly || isSuper);

  return (
    <AdminShell
      nav={nav}
      userNome={user.nome}
      missaoNome={missao?.nome ?? null}
      missaoId={missao?.id ?? null}
      mostrarSeletor={mostrarSeletor}
      missoes={missoes}
      selecionarMissaoAction={selecionarMissao}
      logoutAction={logoutAction}
      selos={selos}
    >
      {children}
    </AdminShell>
  );
}

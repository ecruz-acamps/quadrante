import Link from "next/link";
import { requireRole, getMissaoAtiva } from "@/lib/auth";
import { db } from "@/lib/db";
import CercoPublicoToggle from "./CercoPublicoToggle";
import ExportacaoOculta from "./ExportacaoOculta";
import TunelCloudflare from "./TunelCloudflare";
import { lerStatusTunel } from "@/lib/auxiliarTunel";
import { lerStatusAtualizacao, verificarDisponivel } from "@/lib/atualizacaoSistema";
import AtualizarSistema from "./AtualizarSistema";
import OneDriveConfig from "./OneDriveConfig";
import AssistenteConfig from "./AssistenteConfig";
import { MODELO_PADRAO } from "@/lib/assistenteGemini";
import EntraConfig from "./EntraConfig";
import DiscordConfig from "./DiscordConfig";
import PrefichasConfig from "./PrefichasConfig";
import NucleosAppConfig from "./NucleosAppConfig";
import FotosPrefichas from "./FotosPrefichas";
import { missaoInicialPrefichas, prefichasConfigurada } from "@/lib/prefichas";
import { webhookMascarado } from "@/lib/alertaDiscord";
import { CANAIS, canal, destinoDoCanal } from "@/lib/canaisDiscord";
import { urlsSugeridas } from "@/lib/entraConfig";
import { entraConfigurado } from "@/lib/microsoftAuth";
import { resumoHaAtual } from "@/lib/haEstado";
import { lerInfoHa } from "@/lib/auxiliarHa";
import AltaDisponibilidade from "./AltaDisponibilidade";
import AbaPeloEnderecoAntigo from "./AbaPeloEnderecoAntigo";
import ListaMissoes from "../missoes/ListaMissoes";
import ListaUsuarios from "../usuarios/ListaUsuarios";
import EditorKd from "../cadezao/EditorKd";
import GovernancaConfig from "./GovernancaConfig";

// Cada aba é um endereço (/configuracoes?aba=…) e a página mostra e carrega só a escolhida: antes era uma tela única,
// longa, e o menu do alto só rolava até a seção.
const ABAS = [
  { id: "backup", nome: "Backup", titulo: "Backup" },
  { id: "acesso", nome: "Acesso", titulo: "Acesso pela internet (Cloudflare)" },
  { id: "alta-disponibilidade", nome: "Alta disponibilidade", titulo: "Alta disponibilidade" },
  { id: "microsoft", nome: "Microsoft", titulo: "Microsoft Entra (login e OneDrive)" },
  { id: "atualizacao", nome: "Atualização", titulo: "Atualização do sistema" },
  { id: "exportacao", nome: "Exportação", titulo: "Exportação (Excel)" },
  { id: "prefichas", nome: "Pré-fichas", titulo: "Pré-fichas (fila de espera)" },
  { id: "app-nucleos", nome: "App dos núcleos", titulo: "App dos núcleos" },
  { id: "discord", nome: "Alertas (Discord)", titulo: "Alertas no Discord" },
  { id: "assistente", nome: "Assistente (IA)", titulo: "Assistente (IA) com o Gemini" },
  { id: "cadezao", nome: "Cadezão", titulo: "Cadezão (avaliação individual do servo)" },
  // antes eram itens do menu lateral (/missoes e /usuarios, que agora trazem para cá)
  { id: "missoes", nome: "Missões", titulo: "Missões" },
  { id: "usuarios", nome: "Usuários", titulo: "Usuários" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ onedrive?: string; aba?: string }>;
}) {
  await requireRole("SUPER");
  const { onedrive, aba: abaPedida } = await searchParams;
  const aba: Aba = ABAS.find((a) => a.id === abaPedida)?.id ?? "backup";
  const atual = ABAS.find((a) => a.id === aba)!;

  return (
    <div className={aba === "missoes" ? "max-w-3xl" : "max-w-2xl"}>
      <h1 className="page-title mb-6">Configurações</h1>
      {!abaPedida && <AbaPeloEnderecoAntigo abas={ABAS.map((a) => a.id)} />}

      <nav aria-label="Seções das configurações" className="flex flex-wrap gap-x-5 gap-y-1 mb-6 text-sm border-b border-[var(--line)]">
        {ABAS.map((a) => (
          <Link
            key={a.id}
            href={`/configuracoes?aba=${a.id}`}
            aria-current={a.id === aba ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-1 pb-2 ${
              a.id === aba
                ? "border-[var(--sky)] font-medium text-[var(--ink)]"
                : "border-transparent text-[var(--ink-soft)]/70 hover:text-[var(--ink)]"
            }`}
          >
            {a.nome}
          </Link>
        ))}
      </nav>

      <section id={aba}>
        <h2 className="font-medium text-[var(--ink)] mb-3">{atual.titulo}</h2>
        {aba === "backup" && <AbaBackup aviso={onedrive} />}
        {aba === "microsoft" && <AbaMicrosoft />}
        {aba === "acesso" && <AbaAcesso />}
        {aba === "alta-disponibilidade" && <AbaAltaDisponibilidade />}
        {aba === "atualizacao" && <AbaAtualizacao />}
        {aba === "exportacao" && <AbaExportacao />}
        {aba === "prefichas" && <AbaPrefichas />}
        {aba === "app-nucleos" && <AbaNucleos />}
        {aba === "discord" && <AbaDiscord />}
        {aba === "assistente" && <AbaAssistente />}
        {aba === "cadezao" && <AbaCadezao />}
        {aba === "missoes" && <ListaMissoes />}
        {aba === "usuarios" && <ListaUsuarios />}
      </section>
    </div>
  );
}

async function AbaCadezao() {
  const pendentes = await db.kdResposta.count({ where: { enviadaEm: null } });
  return (
    <div className="space-y-8">
      <GovernancaConfig url={process.env.GOVERNANCA_URL ?? null} temToken={Boolean(process.env.GOVERNANCA_CADEZAO_TOKEN)} pendentes={pendentes} />
      <div>
        <h3 className="font-medium text-[var(--ink)] mb-2">Modelo das perguntas</h3>
        <p className="text-sm text-[var(--ink-soft)]/80 mb-3">
          Cada missão começa com uma cópia deste modelo quando o Cadezão dela é aberto (no menu <strong>Cadezão</strong>); dali
          em diante as perguntas da missão são ajustadas lá, sem mudar o modelo nem as outras missões. O mesmo formulário vale
          para todos os servos, líderes inclusive. Para separar o tema do texto da pergunta, use um travessão: “1. Preparação
          espiritual — Como você…”.
        </p>
        <EditorKd missaoId={null} />
      </div>
    </div>
  );
}

async function AbaBackup({ aviso: onedrive }: { aviso?: string }) {
  const [integracao, missao] = await Promise.all([db.integracaoOneDrive.findUnique({ where: { id: 1 } }), getMissaoAtiva()]);
  return (
    <>
      <div className="card p-4">
        <p className="text-sm text-[var(--ink-soft)]/80 mb-4">
          Baixa uma cópia completa do banco de dados no estado atual. Guarde o arquivo em
          um local seguro (ex: seu computador ou um serviço de nuvem).
        </p>
        <a
          href="/api/backup"
          className="inline-block rounded px-4 py-2 bg-[var(--brass)] text-[var(--ink)] font-medium"
        >
          Baixar backup
        </a>
      </div>

      <div className="card p-4 mt-4">
        <p className="text-sm text-[var(--ink-soft)]/80 mb-4">
          <strong>Levar para um servidor novo:</strong> baixa o sistema completo (banco + configurações) em um único arquivo.
          No servidor novo, abra a tela <code>/restaurar</code>, escolha este arquivo e clique em Restaurar (sem senha).
          O arquivo contém as chaves do sistema: apague-o depois de usar.
        </p>
        <a
          href="/api/backup?completo=1"
          className="inline-block rounded px-4 py-2 border border-[var(--sky)] text-[var(--ink)] font-medium"
        >
          Baixar para levar a outro servidor
        </a>
      </div>

      {missao && (
        <div className="card p-4 mt-4">
          <p className="text-sm text-[var(--ink-soft)]/80 mb-4">
            Controla se o link público do Cerco de Jericó (<code>/cerco/{missao.cercoSlug}</code>)
            aceita novas inscrições. Ao tirar do ar, quem acessar o link vê um aviso de
            &quot;inscrições encerradas&quot; — o resto do app continua funcionando normalmente.
          </p>
          <p className="text-xs text-[var(--ink-soft)]/60 mb-4">
            Status: {missao.cercoPublicado ? "publicado" : "fora do ar"}
          </p>
          <CercoPublicoToggle missaoId={missao.id} cercoPublicado={missao.cercoPublicado} />
        </div>
      )}

      <div id="onedrive">
        <OneDriveConfig
          configurado={entraConfigurado()}
          conta={integracao?.conta ?? null}
          pasta={integracao?.raizId ? { nome: integracao.raizNome ?? "pasta escolhida", url: integracao.raizUrl } : null}
          aviso={onedrive}
        />
      </div>
    </>
  );
}

function AbaMicrosoft() {
  return (
    <EntraConfig
      tenantId={process.env.ENTRA_TENANT_ID ?? ""}
      clientId={process.env.ENTRA_CLIENT_ID ?? ""}
      temSegredo={Boolean(process.env.ENTRA_CLIENT_SECRET)}
      urlLogin={process.env.ENTRA_REDIRECT_URI ?? ""}
      urlOneDrive={process.env.ONEDRIVE_REDIRECT_URI ?? ""}
      sugestao={urlsSugeridas(process.env.TUNEL_HOSTNAME)}
    />
  );
}

async function AbaAcesso() {
  const tunel = await lerStatusTunel();
  return (
    <TunelCloudflare disponivel={tunel.disponivel} ativo={tunel.ativo} hostname={process.env.TUNEL_HOSTNAME ?? null} />
  );
}

async function AbaAltaDisponibilidade() {
  const [ha, infoHa] = await Promise.all([resumoHaAtual(), lerInfoHa()]);
  return (
    <AltaDisponibilidade info={infoHa} resumo={infoHa?.papel ? ha : null} hostname={process.env.TUNEL_HOSTNAME ?? null} />
  );
}

async function AbaAtualizacao() {
  const [atualizacao, disponivel] = await Promise.all([lerStatusAtualizacao(), verificarDisponivel()]);
  return (
    <AtualizarSistema inicial={atualizacao} disponivel={disponivel} />
  );
}

async function AbaExportacao() {
  const missao = await getMissaoAtiva();
  const ocultas = await db.pessoa.findMany({
    where: { ocultarNaExportacao: true },
    select: { id: true, nome: true },
    orderBy: { nome: "asc" },
  });
  const servosAtivos = missao
    ? await db.servo.findMany({
        where: { missaoId: missao.id, status: "ATIVO", pessoa: { ocultarNaExportacao: false } },
        select: { setor: true, pessoa: { select: { id: true, nome: true } } },
        orderBy: { pessoa: { nome: "asc" } },
      })
    : [];
  const candidatas = servosAtivos.map((s) => ({ id: s.pessoa.id, nome: s.pessoa.nome, setor: s.setor }));
  return (
    <ExportacaoOculta ocultas={ocultas} candidatas={candidatas} />
  );
}

async function AbaPrefichas() {
  return (
    <>
      <PrefichasConfig
        url={process.env.PREFICHAS_URL ?? ""}
        temChave={Boolean(process.env.PREFICHAS_CHAVE)}
        missoes={await db.missao.findMany({ select: { id: true, nome: true }, orderBy: { id: "desc" } })}
        inicio={missaoInicialPrefichas()}
      />
      <FotosPrefichas
        configurada={prefichasConfigurada()}
        ultima={await db.sincronizacaoFotos
          .findUnique({ where: { id: 1 } })
          .then((u) => (u ? { em: u.em.toISOString(), fotos: u.fotos, erro: u.erro } : null))}
      />
    </>
  );
}

function AbaNucleos() {
  return (
    <NucleosAppConfig ligado={Boolean(process.env.NUCLEOS_API_CHAVE)} endereco={process.env.NUCLEOS_APP_URL ?? ""} />
  );
}

function AbaAssistente() {
  const chave = process.env.GEMINI_API_KEY;
  return (
    <AssistenteConfig
      chave={chave ? `••••${chave.slice(-4)}` : null}
      modelo={process.env.GEMINI_MODELO || MODELO_PADRAO}
      enviaDados={process.env.GEMINI_ENVIA_DADOS === "1"}
      modeloPadrao={MODELO_PADRAO}
    />
  );
}

function AbaDiscord() {
  return (
    <DiscordConfig
      canais={CANAIS.map((c) => {
        const destino = destinoDoCanal(c.id);
        return {
          id: c.id,
          nome: c.nome,
          descricao: c.descricao,
          atual: webhookMascarado(process.env[c.env]),
          destino: destino && destino !== c.id ? canal(destino).nome : null,
        };
      })}
    />
  );
}

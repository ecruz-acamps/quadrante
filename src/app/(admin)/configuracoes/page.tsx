import { requireRole, getMissaoAtiva } from "@/lib/auth";
import { db } from "@/lib/db";
import CercoPublicoToggle from "./CercoPublicoToggle";
import ExportacaoOculta from "./ExportacaoOculta";
import TunelCloudflare from "./TunelCloudflare";
import { lerStatusTunel } from "@/lib/auxiliarTunel";
import { lerStatusAtualizacao, verificarDisponivel } from "@/lib/atualizacaoSistema";
import AtualizarSistema from "./AtualizarSistema";
import OneDriveConfig from "./OneDriveConfig";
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

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ onedrive?: string }>;
}) {
  await requireRole("SUPER");
  const { onedrive } = await searchParams;
  const integracao = await db.integracaoOneDrive.findUnique({ where: { id: 1 } });
  const tunel = await lerStatusTunel();
  const [atualizacao, disponivel] = await Promise.all([lerStatusAtualizacao(), verificarDisponivel()]);
  const missao = await getMissaoAtiva();
  const [ha, infoHa] = await Promise.all([resumoHaAtual(), lerInfoHa()]);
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
    <div className="max-w-2xl">
      <h1 className="page-title mb-6">Configurações</h1>

      <nav className="flex gap-4 mb-6 text-sm border-b border-[var(--line)]">
        <a href="#backup" className="px-1 pb-2 border-b-2 border-[var(--sky)] text-[var(--ink)] font-medium">
          Backup
        </a>
        <a href="#acesso" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          Acesso
        </a>
        <a href="#alta-disponibilidade" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          Alta disponibilidade
        </a>
        <a href="#microsoft" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          Microsoft
        </a>
        <a href="#atualizacao" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          Atualização
        </a>
        <a href="#exportacao" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          Exportação
        </a>
        <a href="#prefichas" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          Pré-fichas
        </a>
        <a href="#app-nucleos" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          App dos núcleos
        </a>
        <a href="#discord" className="px-1 pb-2 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]">
          Alertas (Discord)
        </a>
      </nav>

      <section id="backup" className="scroll-mt-4">
        <h2 className="font-medium text-[var(--ink)] mb-3">Backup</h2>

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

        <section id="onedrive" className="scroll-mt-4">
          <OneDriveConfig
            configurado={entraConfigurado()}
            conta={integracao?.conta ?? null}
            pasta={integracao?.raizId ? { nome: integracao.raizNome ?? "pasta escolhida", url: integracao.raizUrl } : null}
            aviso={onedrive}
          />
        </section>
      </section>

      <section id="microsoft" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">Microsoft Entra (login e OneDrive)</h2>
        <EntraConfig
          tenantId={process.env.ENTRA_TENANT_ID ?? ""}
          clientId={process.env.ENTRA_CLIENT_ID ?? ""}
          temSegredo={Boolean(process.env.ENTRA_CLIENT_SECRET)}
          urlLogin={process.env.ENTRA_REDIRECT_URI ?? ""}
          urlOneDrive={process.env.ONEDRIVE_REDIRECT_URI ?? ""}
          sugestao={urlsSugeridas(process.env.TUNEL_HOSTNAME)}
        />
      </section>

      <section id="acesso" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">Acesso pela internet (Cloudflare)</h2>
        <TunelCloudflare disponivel={tunel.disponivel} ativo={tunel.ativo} hostname={process.env.TUNEL_HOSTNAME ?? null} />
      </section>

      <section id="alta-disponibilidade" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">Alta disponibilidade</h2>
        <AltaDisponibilidade info={infoHa} resumo={infoHa?.papel ? ha : null} hostname={process.env.TUNEL_HOSTNAME ?? null} />
      </section>

      <section id="atualizacao" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">Atualização do sistema</h2>
        <AtualizarSistema inicial={atualizacao} disponivel={disponivel} />
      </section>

      <section id="exportacao" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">Exportação (Excel)</h2>
        <ExportacaoOculta ocultas={ocultas} candidatas={candidatas} />
      </section>

      <section id="prefichas" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">Pré-fichas (fila de espera)</h2>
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
      </section>

      <section id="app-nucleos" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">App dos núcleos</h2>
        <NucleosAppConfig ligado={Boolean(process.env.NUCLEOS_API_CHAVE)} endereco={process.env.NUCLEOS_APP_URL ?? ""} />
      </section>

      <section id="discord" className="scroll-mt-4 mt-10">
        <h2 className="font-medium text-[var(--ink)] mb-3">Alertas no Discord</h2>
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
      </section>
    </div>
  );
}

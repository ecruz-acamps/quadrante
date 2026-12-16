// API do app dos núcleos (/api/nucleos/v1/...): o app dos núcleos (ecruz-acamps/fichas-online) não guarda fichas e
// pede tudo aqui, sempre de UM núcleo e UMA missão, com a chave NUCLEOS_API_CHAVE (Configurações › App dos núcleos)
// e o nome de quem fez (X-Nucleos-Usuario), que vai para o registro de desistência e para o aviso no Discord.
// Quem pode ver quais núcleos é decidido no app dos núcleos (contas e núcleos de cada conta); aqui a chave é do app.
// Regras puras em nucleosApiRegras.ts.
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "./db";
import { NUCLEOS } from "./nucleos";
import { alertar } from "./notificacoes";
import { excedeuLimite } from "./rateLimit";
import { lerDados, novaContraSenha } from "./fichaOnline";
import { formatarContraSenha, numeroFicha } from "./fichaOnlineRegras";
import { pdfDaFichaOnline } from "./fichaOnlinePdf";
import { registrarDesistenciaFichaOnline } from "./desistencia";
import {
  autorNoQuadrante, chaveDoCabecalho, lerAutor, lerRota, linkPublicoFicha, resumoDoNucleo, ROTULO_SITUACAO_NUCLEO, situacaoNucleo,
  type Autor, type Rota,
} from "./nucleosApiRegras";

export const nucleosApiConfigurada = () => Boolean(process.env.NUCLEOS_API_CHAVE);

const json = (dados: unknown, status = 200) =>
  Response.json(dados, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
const erro = (mensagem: string, status: number) => json({ mensagem }, status);

// comparação em tempo constante (os dois lados viram hash do mesmo tamanho)
function chaveConfere(recebida: string | null): boolean {
  const certa = process.env.NUCLEOS_API_CHAVE;
  if (!certa || !recebida) return false;
  const a = crypto.createHash("sha256").update(recebida).digest();
  const b = crypto.createHash("sha256").update(certa).digest();
  return crypto.timingSafeEqual(a, b);
}

// missões que o app dos núcleos enxerga: ficha online aberta, ou com fichas online e ainda não encerrada
// (depois de fechar a ficha online o núcleo ainda acompanha e marca desistência até o acampamento)
async function missoesVisiveis() {
  const missoes = await db.missao.findMany({
    where: { OR: [{ fichaOnlinePublicada: true }, { encerradaEm: null, fichasOnline: { some: {} } }] },
    select: { id: true, nome: true, tipo: true, ano: true, dataInicio: true, dataFim: true, fichaOnlinePublicada: true, cercoSlug: true },
    orderBy: { id: "desc" },
  });
  return missoes;
}

async function missaoDoPedido(missaoId: number) {
  return (await missoesVisiveis()).find((m) => m.id === missaoId) ?? null;
}

function avisar(titulo: string, texto: string, missao: string, nucleo: string, autor: Autor) {
  after(() =>
    alertar("quadrante", titulo, texto, [
      { name: "Missão", value: missao },
      { name: "Núcleo", value: nucleo },
      { name: "Por", value: `${autor.nome}${autor.conta ? ` (${autor.conta})` : ""}, app dos núcleos` },
    ]),
  );
}

export async function responderNucleos(req: Request, partes: string[]): Promise<Response> {
  if (!nucleosApiConfigurada()) return erro("O app dos núcleos não está ligado neste Quadrante (Configurações › App dos núcleos).", 503);
  if (!chaveConfere(chaveDoCabecalho(req.headers.get("authorization")))) {
    return erro("Chave do app dos núcleos recusada. Gere outra em Configurações › App dos núcleos.", 401);
  }
  const rota = lerRota(req.method, partes);
  if (rota === null) return erro("Endereço não encontrado.", 404);
  if (rota === "metodo") return erro("Método não aceito neste endereço.", 405);
  if (rota.tipo === "status") return json({ ok: true, nucleos: NUCLEOS });
  if (rota.tipo === "missoes") {
    const missoes = await missoesVisiveis();
    return json({
      missoes: missoes.map((m) => ({
        id: m.id, nome: m.nome, tipo: m.tipo, ano: m.ano, dataInicio: m.dataInicio, dataFim: m.dataFim, fichaOnlineAberta: m.fichaOnlinePublicada,
      })),
    });
  }

  const autor = lerAutor(req.headers.get("x-nucleos-usuario"), req.headers.get("x-nucleos-conta"));
  if (!autor) return erro("Falta o nome de quem está fazendo o pedido (X-Nucleos-Usuario).", 400);
  if (!(NUCLEOS as readonly string[]).includes(rota.nucleo)) return erro("Núcleo fora da lista do Quadrante.", 404);
  const missao = await missaoDoPedido(rota.missaoId);
  if (!missao) return erro("Missão sem ficha online para os núcleos.", 404);
  // freio contra uso errado da chave (ex.: um laço no app): por núcleo, generoso para o uso normal
  if (excedeuLimite(`nucleos:${rota.missaoId}:${rota.nucleo}`, 600, 60_000)) return erro("Muitos pedidos. Aguarde um minuto.", 429);

  switch (rota.tipo) {
    case "fichas":
      return listarFichas(missao, rota.nucleo);
    case "cartoes":
      return cartoes(req, missao, rota.nucleo, autor);
    default:
      return acaoNaFicha(req, rota, missao, autor);
  }
}

type MissaoApi = NonNullable<Awaited<ReturnType<typeof missaoDoPedido>>>;

async function listarFichas(missao: MissaoApi, nucleo: string) {
  const [fichas, desistencias] = await Promise.all([
    db.fichaOnline.findMany({
      where: { missaoId: missao.id, nucleo },
      select: {
        id: true, numero: true, status: true, nome: true, celular: true, enviadaEm: true, confirmadaEm: true, motivoDevolucao: true,
        neocampistaId: true, selfie: { select: { fichaId: true } },
      },
      orderBy: { numero: "asc" },
    }),
    db.desistenciaNeocampista.findMany({
      where: { missaoId: missao.id, nucleo },
      select: { numero: true, nome: true, motivo: true, desistiuEm: true, desistiuPor: true },
      orderBy: { desistiuEm: "desc" },
    }),
  ]);
  const numeros = fichas.map((f) => f.numero);
  const papel = new Set(
    (await db.neocampista.findMany({ where: { missaoId: missao.id, numero: { in: numeros } }, select: { id: true, numero: true } }))
      .filter((n) => !fichas.some((f) => f.neocampistaId === n.id))
      .map((n) => n.numero),
  );
  const ids = fichas.map((f) => f.neocampistaId).filter((n): n is number => n !== null);
  const neos = new Map(
    (await db.neocampista.findMany({ where: { id: { in: ids } }, select: { id: true, pagamento: true, situacao: true } })).map((n) => [n.id, n]),
  );
  const desistiu = new Set(desistencias.map((d) => d.numero));
  const linhas = fichas.map((f) => {
    const situacao = situacaoNucleo({ status: f.status, usadaNoPapel: f.status === "DISPONIVEL" && papel.has(f.numero), desistiu: desistiu.has(f.numero) });
    const neo = f.status === "CONFIRMADA" && f.neocampistaId ? neos.get(f.neocampistaId) : undefined;
    return {
      numero: f.numero,
      situacao,
      rotulo: ROTULO_SITUACAO_NUCLEO[situacao],
      nome: f.nome,
      celular: f.celular,
      enviadaEm: f.enviadaEm,
      confirmadaEm: f.confirmadaEm,
      motivoDevolucao: f.status === "DEVOLVIDA" ? f.motivoDevolucao : null,
      temSelfie: Boolean(f.selfie),
      pagamento: neo?.pagamento ?? null,
      situacaoFicha: neo?.situacao ?? null, // situação em Fichas (PENDENTE, OK...) depois de confirmada
    };
  });
  return json({
    missao: { id: missao.id, nome: missao.nome, fichaOnlineAberta: missao.fichaOnlinePublicada },
    nucleo,
    resumo: resumoDoNucleo(linhas.map((l) => l.situacao), desistencias.length),
    fichas: linhas,
    desistencias,
  });
}

async function cartoes(req: Request, missao: MissaoApi, nucleo: string, autor: Autor) {
  const fichas = await db.fichaOnline.findMany({
    where: { missaoId: missao.id, nucleo, status: { not: "CONFIRMADA" } },
    select: { numero: true, contraSenha: true, status: true },
    orderBy: { numero: "asc" },
  });
  const link = linkPublicoFicha(missao.cercoSlug, process.env.TUNEL_HOSTNAME, req.headers.get("x-forwarded-host") ?? req.headers.get("host"), req.headers.get("x-forwarded-proto"));
  avisar(`🖨️ Cartões de contra-senha abertos para imprimir (${fichas.length})`, "", missao.nome, nucleo, autor);
  return json({
    missao: { id: missao.id, nome: missao.nome },
    nucleo,
    link,
    cartoes: fichas.map((f) => ({ numero: f.numero, contraSenha: formatarContraSenha(f.contraSenha), preenchida: f.status !== "DISPONIVEL" })),
  });
}

async function acaoNaFicha(req: Request, rota: Extract<Rota, { numero: number }>, missao: MissaoApi, autor: Autor): Promise<Response> {
  const ficha = await db.fichaOnline.findUnique({
    where: { missaoId_numero: { missaoId: missao.id, numero: rota.numero } },
    include: { selfie: { select: { atualizadaEm: true } } },
  });
  // ficha de outro núcleo responde igual a inexistente
  if (!ficha || ficha.nucleo !== rota.nucleo) return erro("Ficha não encontrada neste núcleo.", 404);
  const nome = `nº ${numeroFicha(ficha.numero)}${ficha.nome ? ` (${ficha.nome})` : ""}`;

  switch (rota.tipo) {
    case "ficha": {
      const usadaNoPapel =
        ficha.status === "DISPONIVEL" && Boolean(await db.neocampista.findUnique({ where: { missaoId_numero: { missaoId: missao.id, numero: ficha.numero } }, select: { id: true } }));
      const desistiu = ficha.status === "DISPONIVEL" && Boolean(await db.desistenciaNeocampista.findFirst({ where: { missaoId: missao.id, numero: ficha.numero }, select: { id: true } }));
      const situacao = situacaoNucleo({ status: ficha.status, usadaNoPapel, desistiu });
      const neo = ficha.status === "CONFIRMADA" && ficha.neocampistaId
        ? await db.neocampista.findUnique({ where: { id: ficha.neocampistaId }, select: { pagamento: true, situacao: true } })
        : null;
      return json({
        numero: ficha.numero,
        situacao,
        rotulo: ROTULO_SITUACAO_NUCLEO[situacao],
        contraSenha: ficha.status === "CONFIRMADA" ? null : formatarContraSenha(ficha.contraSenha),
        dados: lerDados(ficha.dados),
        enviadaEm: ficha.enviadaEm,
        aceiteEm: ficha.aceiteEm,
        motivoDevolucao: ficha.status === "DEVOLVIDA" ? ficha.motivoDevolucao : null,
        confirmadaEm: ficha.confirmadaEm,
        confirmadaPor: ficha.confirmadaPor,
        temSelfie: Boolean(ficha.selfie),
        pagamento: neo?.pagamento ?? null,
        situacaoFicha: neo?.situacao ?? null,
      });
    }
    case "selfie": {
      const s = await db.fichaOnlineSelfie.findUnique({ where: { fichaId: ficha.id } });
      if (!s) return erro("Sem selfie.", 404);
      return new Response(Buffer.from(s.dados), {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private, no-store",
          "Content-Security-Policy": "default-src 'none'",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    case "pdf": {
      const gerado = await pdfDaFichaOnline(ficha.id);
      if (!gerado) return erro("Ficha ainda não preenchida.", 404);
      const nomeAscii = gerado.nome.normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/["\\]/g, "");
      return new Response(Buffer.from(gerado.pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": `inline; filename="${nomeAscii}"; filename*=UTF-8''${encodeURIComponent(gerado.nome)}`,
        },
      });
    }
    case "contraSenha": {
      if (ficha.status === "CONFIRMADA") return erro("Ficha já confirmada: a contra-senha não abre mais a ficha.", 409);
      const contraSenha = novaContraSenha();
      await db.fichaOnline.update({ where: { id: ficha.id }, data: { contraSenha } });
      revalidatePath("/fichas/online");
      avisar(`🔑 Contra-senha trocada: ficha ${nome}`, "A contra-senha anterior deixou de valer.", missao.nome, rota.nucleo, autor);
      return json({ ok: true, numero: ficha.numero, contraSenha: formatarContraSenha(contraSenha) });
    }
    case "desistencia": {
      let corpo: { motivo?: unknown } = {};
      try {
        corpo = ((await req.json()) as { motivo?: unknown } | null) ?? {};
      } catch {
        return erro("Corpo do pedido inválido.", 400);
      }
      const r = await registrarDesistenciaFichaOnline(ficha.id, corpo.motivo, autorNoQuadrante(autor));
      if (r.erro) return erro(r.erro, 409);
      avisar(`🚪 Desistência: ficha ${nome}`, `Motivo: ${String(corpo.motivo ?? "").trim().slice(0, 500)}\nO nº ficou livre com a mesma contra-senha.`, missao.nome, rota.nucleo, autor);
      return json({ ok: true, numero: ficha.numero });
    }
  }
}

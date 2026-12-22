// API do app dos núcleos (/api/nucleos/v1/...), com a chave NUCLEOS_API_CHAVE (Configurações › App dos núcleos).
// A ficha online mora no app (ecruz-acamps/fichas-online); aqui chegam só os números de cada núcleo e as fichas já
// aprovadas pelo núcleo, que viram neocampista. Regras puras (rotas, formato, o que muda) em nucleosApiRegras.ts.
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "./db";
import { NUCLEOS } from "./nucleos";
import { alertar } from "./notificacoes";
import { excedeuLimite } from "./rateLimit";
import { conferirCpfPrefichas } from "./fichaOnline";
import { FICHA_ONLINE_LIBERADA, numeroFicha, textoConferencia } from "./fichaOnlineRegras";
import { gravarNeocampistaDaFicha } from "./fichaOnlineConfirmar";
import { enviarPdfFichaOnline } from "./fichaOnlinePdf";
import {
  autorNoQuadrante, chaveDoCabecalho, lerAutor, lerFichaRecebida, lerNumeros, lerPagamento, lerRota, planoNumeros, situacaoComConferido, type Autor,
} from "./nucleosApiRegras";
import { enviarComprovante, removerComprovante, situacaoPermitida } from "./comprovante";
import { oneDrive, type Arquivos } from "./oneDrive";

// o OneDrive dos comprovantes (nos testes, um falso)
let oneDriveTeste: Arquivos | null = null;
export const usarOneDriveDeTeste = (od: Arquivos | null) => (oneDriveTeste = od);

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

async function corpoJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

// fora de uma requisição do Next (nos testes) revalidar e "after" não existem: ignora
function revalidarFichas() {
  try {
    for (const p of ["/fichas", "/fichas/nucleos", "/"]) revalidatePath(p);
  } catch {
    /* sem requisição */
  }
}
function depois(fn: () => Promise<unknown>) {
  try {
    after(fn);
  } catch {
    /* sem requisição */
  }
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
    // todas as missões não encerradas, com o que a ficha pública do app mostra
    const missoes = await db.missao.findMany({
      where: { encerradaEm: null },
      select: { id: true, nome: true, tipo: true, ano: true, cercoSlug: true, dataInicio: true, dataFim: true, valorCampista: true, pixChave: true, contatoFinanceiro: true },
      orderBy: { id: "desc" },
    });
    // fichas online ainda criadas aqui (com contra-senha), que o app precisa migrar antes de usar a missão
    const daqui = await db.fichaOnline.groupBy({
      by: ["missaoId", "status"],
      where: { missaoId: { in: missoes.map((m) => m.id) }, contraSenha: { not: "" } },
      _count: true,
    });
    const semNucleo = await db.fichaOnline.groupBy({
      by: ["missaoId"],
      where: { missaoId: { in: missoes.map((m) => m.id) }, contraSenha: { not: "" }, nucleo: null, status: { not: "CONFIRMADA" } },
      _count: true,
    });
    const fichasDaqui = (id: number) => {
      const g = daqui.filter((x) => x.missaoId === id);
      const total = g.reduce((n, x) => n + x._count, 0);
      if (!total) return null;
      return {
        total,
        preenchidas: g.filter((x) => x.status !== "DISPONIVEL").reduce((n, x) => n + x._count, 0),
        semNucleo: semNucleo.find((x) => x.missaoId === id)?._count ?? 0,
      };
    };
    return json({
      missoes: missoes.map((m) => ({
        id: m.id, nome: m.nome, tipo: m.tipo, ano: m.ano, slug: m.cercoSlug, dataInicio: m.dataInicio, dataFim: m.dataFim,
        valor: m.valorCampista, pixChave: m.pixChave, contatoFinanceiro: m.contatoFinanceiro, fichasOnlineNoQuadrante: fichasDaqui(m.id),
      })),
    });
  }

  const missao = await db.missao.findUnique({ where: { id: rota.missaoId }, select: { id: true, nome: true, encerradaEm: true, fichaOnlineNoApp: true } });
  if (!missao) return erro("Missão não encontrada no Quadrante.", 404);
  // freio contra uso errado da chave (ex.: um laço no app): por missão, generoso para o uso normal
  if (excedeuLimite(`nucleos:${missao.id}`, 600, 60_000)) return erro("Muitos pedidos. Aguarde um minuto.", 429);
  if (rota.tipo === "selfieMigracao") return selfieDaMigracao(missao, rota.numero);
  if (rota.tipo === "migracao") return exportarParaMigracao(missao);
  const corpo = await corpoJson(req);
  if (corpo === undefined) return erro("Corpo do pedido inválido.", 400);

  if (rota.tipo === "numeros") return receberNumeros(missao, corpo);
  if (rota.tipo === "pagamento") return receberPagamento(missao, rota.numero, corpo);
  const autor = lerAutor(req.headers.get("x-nucleos-usuario"), req.headers.get("x-nucleos-conta"));
  if (!autor) return erro("Falta o nome de quem aprovou a ficha (X-Nucleos-Usuario).", 400);
  return receberFicha(missao, rota.numero, corpo, autor);
}

type MissaoApi = { id: number; nome: string; encerradaEm: Date | null; fichaOnlineNoApp: boolean };

// ---------- números de cada núcleo ----------
// O app manda TODOS os números da missão (núcleo e se já foram preenchidos). A primeira vez marca a missão como
// "ficha online no app": fecha a ficha online antiga daqui. Se ainda houver fichas online criadas aqui (com
// contra-senha), recusa: elas precisam ser migradas para o app antes.
async function receberNumeros(missao: MissaoApi, corpo: unknown) {
  const lidos = lerNumeros(corpo, NUCLEOS);
  if ("erro" in lidos) return erro(lidos.erro, 400);
  const limpar = !missao.fichaOnlineNoApp && lidos.migrada;
  if (!missao.fichaOnlineNoApp && !lidos.migrada) {
    const daqui = await db.fichaOnline.count({ where: { missaoId: missao.id, contraSenha: { not: "" } } });
    if (daqui > 0) {
      return erro(`O ${missao.nome} tem ${daqui} ficha(s) online criada(s) no Quadrante. Migre-as para o app antes de usá-lo nesta missão.`, 409);
    }
  }
  const atuais = await db.fichaOnline.findMany({ where: { missaoId: missao.id }, select: { id: true, numero: true, nucleo: true, status: true } });
  const plano = planoNumeros(atuais, lidos.numeros);
  await db.$transaction(async (tx) => {
    if (!missao.fichaOnlineNoApp) await tx.missao.update({ where: { id: missao.id }, data: { fichaOnlineNoApp: true, fichaOnlinePublicada: false } });
    if (limpar) {
      // migradas para o app: aqui não fica contra-senha, nem os dados e a selfie de quem ainda não foi confirmado
      const naoConfirmadas = { missaoId: missao.id, status: { not: "CONFIRMADA" } };
      await tx.fichaOnlineSelfie.deleteMany({ where: { ficha: naoConfirmadas } });
      await tx.fichaOnline.updateMany({ where: naoConfirmadas, data: { ...FICHA_ONLINE_LIBERADA, status: undefined } });
      await tx.fichaOnline.updateMany({ where: { missaoId: missao.id }, data: { contraSenha: "" } });
    }
    if (plano.apagar.length) await tx.fichaOnline.deleteMany({ where: { id: { in: plano.apagar } } });
    if (plano.criar.length) await tx.fichaOnline.createMany({ data: plano.criar.map((c) => ({ missaoId: missao.id, contraSenha: "", ...c })) });
    for (const a of plano.atualizar) await tx.fichaOnline.update({ where: { id: a.id }, data: { nucleo: a.nucleo, status: a.status } });
  });

  // números do app (ainda não recebidos aqui) que já são ficha de papel em Fichas: o app não deixa preencher
  const naoConfirmados = lidos.numeros.filter((n) => !atuais.some((a) => a.numero === n.numero && a.status === "CONFIRMADA")).map((n) => n.numero);
  const usadasNoPapel = (
    await db.neocampista.findMany({ where: { missaoId: missao.id, numero: { in: naoConfirmados } }, select: { numero: true } })
  ).map((n) => n.numero);

  // aprovadas no app e liberadas aqui: vão com a última desistência do número, se houver (sem ela, a ficha foi excluída)
  const desistencias = plano.liberadas.length
    ? await db.desistenciaNeocampista.findMany({
        where: { missaoId: missao.id, numero: { in: plano.liberadas } },
        select: { numero: true, motivo: true, desistiuEm: true, desistiuPor: true },
        orderBy: { desistiuEm: "desc" },
      })
    : [];
  const liberadas = plano.liberadas.map((numero) => {
    const d = desistencias.find((x) => x.numero === numero);
    return { numero, desistencia: d ? { motivo: d.motivo, desistiuEm: d.desistiuEm, desistiuPor: d.desistiuPor } : null };
  });
  if (plano.criar.length || plano.apagar.length || plano.atualizar.length) revalidarFichas();
  // fichas do app que estão "OK - PAGO" aqui (a secretaria conferiu, ou o núcleo pelo app): o app mostra como pagas
  const doApp = await db.fichaOnline.findMany({ where: { missaoId: missao.id, status: "CONFIRMADA", neocampistaId: { not: null } }, select: { neocampistaId: true } });
  const pagas = (
    await db.neocampista.findMany({ where: { id: { in: doApp.map((f) => f.neocampistaId!) }, situacao: "OK" }, select: { numero: true }, orderBy: { numero: "asc" } })
  ).map((f) => f.numero);
  return json({ ok: true, liberadas, usadasNoPapel, pagas });
}

// ---------- migração das fichas online criadas aqui ----------
// Para o app trazer a missão: fecha a ficha online daqui (ninguém mais preenche aqui) e manda tudo, sem as selfies
// (o app pede uma a uma). Depois de gravar lá, o app sincroniza os números com "migrada", e aí as contra-senhas e
// os dados das não confirmadas são apagados daqui.
async function exportarParaMigracao(missao: MissaoApi) {
  if (missao.fichaOnlineNoApp) return erro("As fichas online desta missão já estão no app.", 409);
  // diz se estava aberta, para o app abrir lá do mesmo jeito (repetida depois de uma falha, já vem fechada)
  const antes = await db.missao.findUniqueOrThrow({ where: { id: missao.id }, select: { fichaOnlinePublicada: true } });
  await db.missao.update({ where: { id: missao.id }, data: { fichaOnlinePublicada: false } });
  revalidarFichas();
  const [fichas, desistencias] = await Promise.all([
    db.fichaOnline.findMany({
      where: { missaoId: missao.id, contraSenha: { not: "" } },
      include: { selfie: { select: { fichaId: true } } },
      orderBy: { numero: "asc" },
    }),
    db.desistenciaNeocampista.findMany({
      where: { missaoId: missao.id },
      select: { numero: true, nucleo: true, nome: true, cpf: true, celular: true, motivo: true, desistiuEm: true, desistiuPor: true },
      orderBy: { desistiuEm: "asc" },
    }),
  ]);
  // confirmada sem núcleo na ficha online: vale o núcleo escolhido na confirmação (o do neocampista)
  const ids = fichas.filter((f) => !f.nucleo && f.neocampistaId).map((f) => f.neocampistaId!);
  const nucleoNeo = new Map((await db.neocampista.findMany({ where: { id: { in: ids } }, select: { id: true, nucleo: true } })).map((n) => [n.id, n.nucleo]));
  depois(() =>
    alertar("quadrante", `📦 Fichas online do ${missao.nome} levadas para o app dos núcleos`, `${fichas.length} ficha(s). A ficha online daqui foi fechada.`),
  );
  return json({
    fichas: fichas.map((f) => ({
      numero: f.numero,
      nucleo: f.nucleo ?? (f.neocampistaId ? (nucleoNeo.get(f.neocampistaId) ?? null) : null),
      status: f.status,
      contraSenha: f.contraSenha,
      nome: f.nome, cpf: f.cpf, celular: f.celular, dados: f.dados,
      enviadaEm: f.enviadaEm, ipEnvio: f.ipEnvio, aceiteEm: f.aceiteEm, motivoDevolucao: f.motivoDevolucao,
      confirmadaEm: f.confirmadaEm, confirmadaPor: f.confirmadaPor,
      temSelfie: Boolean(f.selfie),
    })),
    desistencias,
    fichaOnlineAberta: antes.fichaOnlinePublicada,
  });
}

async function selfieDaMigracao(missao: MissaoApi, numero: number) {
  if (missao.fichaOnlineNoApp) return erro("As fichas online desta missão já estão no app.", 409);
  const f = await db.fichaOnline.findUnique({ where: { missaoId_numero: { missaoId: missao.id, numero } }, include: { selfie: true } });
  if (!f?.selfie) return erro("Sem selfie.", 404);
  return new Response(Buffer.from(f.selfie.dados), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

// ---------- ficha aprovada pelo núcleo ----------
// Vira (ou atualiza) o neocampista de mesmo número, como a confirmação da tela Fichas online; o PDF vai para o
// OneDrive. Reenvio da mesma ficha (mesmo CPF) é aceito sem duplicar: o app tenta de novo quando não ouve a resposta.
async function receberFicha(missao: MissaoApi, numero: number, corpo: unknown, autor: Autor) {
  if (missao.encerradaEm) return erro("Missão já encerrada no Quadrante.", 409);
  const f = lerFichaRecebida(corpo, NUCLEOS);
  if ("erro" in f) return erro(f.erro, 400);
  const d = f.dados;
  const linha = await db.fichaOnline.findUnique({ where: { missaoId_numero: { missaoId: missao.id, numero } } });
  if (linha?.status === "CONFIRMADA" && linha.cpf !== d.cpf) {
    return erro(`O nº ${numeroFicha(numero)} já foi recebido aqui com a ficha de ${linha.nome ?? "outra pessoa"}. Confira o número.`, 409);
  }
  const r = await gravarNeocampistaDaFicha({ missaoId: missao.id, numero, neocampistaId: linha?.neocampistaId ?? null }, d, f.nucleo);
  if (!r.ok) return erro(r.erro, 409);

  const jaRecebida = linha?.status === "CONFIRMADA";
  const conferencia = jaRecebida && linha.prefichas ? JSON.parse(linha.prefichas) : await conferirCpfPrefichas(missao.id, d.cpf);
  const dados = {
    nucleo: f.nucleo,
    status: "CONFIRMADA",
    contraSenha: "",
    nome: d.nome,
    cpf: d.cpf,
    celular: d.celular,
    dados: JSON.stringify(d),
    enviadaEm: f.enviadaEm,
    aceiteEm: f.aceiteEm,
    ipEnvio: f.ipEnvio,
    prefichas: JSON.stringify(conferencia),
    motivoDevolucao: null,
    confirmadaEm: f.aprovadaEm,
    confirmadaPor: autorNoQuadrante(autor),
    neocampistaId: r.neocampistaId,
  };
  const ficha = await db.$transaction(async (tx) => {
    const salva = await tx.fichaOnline.upsert({
      where: { missaoId_numero: { missaoId: missao.id, numero } },
      create: { missaoId: missao.id, numero, ...dados },
      update: dados,
    });
    await tx.fichaOnlineSelfie.upsert({ where: { fichaId: salva.id }, create: { fichaId: salva.id, dados: f.selfie }, update: { dados: f.selfie } });
    return salva;
  });
  revalidarFichas();
  if (!jaRecebida) {
    const pre = textoConferencia(conferencia, d.nome);
    depois(async () => {
      await enviarPdfFichaOnline(ficha.id).catch(() => undefined);
      await alertar("quadrante", `📥 Ficha nº ${numeroFicha(numero)} aprovada pelo núcleo`, `${d.nome} entrou em Fichas (situação pendente).\n${pre.tom === "alerta" ? "⚠️ " : ""}${pre.texto}`, [
        { name: "Missão", value: missao.nome },
        { name: "Núcleo", value: f.nucleo },
        { name: "Aprovada por", value: `${autor.nome}${autor.conta ? ` (${autor.conta})` : ""}, app dos núcleos` },
      ]);
    });
  }
  return json({ ok: true, numero, neocampistaId: r.neocampistaId, jaRecebida });
}

// ---------- pagamento: comprovante do WhatsApp e "pagamento conferido" pelo núcleo ----------
// O comprovante vai para o OneDrive como o enviado à mão em Fichas (pagamento vira PIX); o conferido do núcleo põe a
// ficha pendente em "OK - PAGO" (e desfeito, volta). Responde se a ficha está paga aqui.
async function receberPagamento(missao: MissaoApi, numero: number, corpo: unknown) {
  const p = lerPagamento(corpo);
  if ("erro" in p) return erro(p.erro, 400);
  const linha = await db.fichaOnline.findUnique({ where: { missaoId_numero: { missaoId: missao.id, numero } }, select: { status: true, neocampistaId: true } });
  if (linha?.status !== "CONFIRMADA" || !linha.neocampistaId) return erro(`A ficha nº ${numeroFicha(numero)} ainda não chegou aqui.`, 404);
  const id = linha.neocampistaId;
  let f = await db.neocampista.findUniqueOrThrow({ where: { id } });

  const trocar = p.comprovante && p.comprovante.id !== f.comprovanteApp;
  const tirar = !p.comprovante && f.comprovanteApp !== null; // só tira o que veio do app (não o enviado à mão aqui)
  if (trocar || tirar) {
    if (!(await db.integracaoOneDrive.findUnique({ where: { id: 1 }, select: { id: true } })) && !oneDriveTeste) {
      return erro("O OneDrive não está conectado no Quadrante: o comprovante fica para depois.", 503);
    }
    const od = oneDriveTeste ?? oneDrive(db);
    try {
      if (trocar) {
        if (!f.pagamento) await db.neocampista.update({ where: { id }, data: { pagamento: "PIX" } });
        await enviarComprovante(id, `comprovante-whatsapp${p.comprovante!.extensao}`, p.comprovante!.arquivo, db, od);
        await db.neocampista.update({ where: { id }, data: { comprovanteApp: p.comprovante!.id } });
      } else {
        await removerComprovante(id, db, od);
        await db.neocampista.update({ where: { id }, data: { comprovanteApp: null } });
      }
    } catch (e) {
      return erro(`O comprovante não foi para o OneDrive: ${(e as Error).message ?? "erro"}`.slice(0, 300), 502);
    }
    f = await db.neocampista.findUniqueOrThrow({ where: { id } });
  }

  const antes = Boolean(f.pagamentoConferidoApp), agora = Boolean(p.conferido);
  if (antes !== agora || (agora && f.pagamentoConferidoAppPor !== p.conferido!.por)) {
    const situacao = situacaoPermitida(f.pagamento, situacaoComConferido(f.situacao, antes, agora), Boolean(f.comprovanteItemId));
    f = await db.neocampista.update({
      where: { id },
      data: { situacao, pagamentoConferidoApp: p.conferido?.em ?? null, pagamentoConferidoAppPor: p.conferido?.por ?? null },
    });
  }
  revalidarFichas();
  return json({ ok: true, pago: f.situacao === "OK" });
}

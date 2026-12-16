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
import { numeroFicha, textoConferencia } from "./fichaOnlineRegras";
import { gravarNeocampistaDaFicha } from "./fichaOnlineConfirmar";
import { enviarPdfFichaOnline } from "./fichaOnlinePdf";
import {
  autorNoQuadrante, chaveDoCabecalho, lerAutor, lerFichaRecebida, lerNumeros, lerRota, planoNumeros, type Autor,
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
    for (const p of ["/fichas", "/fichas/online", "/fichas/nucleos", "/"]) revalidatePath(p);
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
    return json({
      missoes: missoes.map((m) => ({
        id: m.id, nome: m.nome, tipo: m.tipo, ano: m.ano, slug: m.cercoSlug, dataInicio: m.dataInicio, dataFim: m.dataFim,
        valor: m.valorCampista, pixChave: m.pixChave, contatoFinanceiro: m.contatoFinanceiro,
      })),
    });
  }

  const missao = await db.missao.findUnique({ where: { id: rota.missaoId }, select: { id: true, nome: true, encerradaEm: true, fichaOnlineNoApp: true } });
  if (!missao) return erro("Missão não encontrada no Quadrante.", 404);
  // freio contra uso errado da chave (ex.: um laço no app): por missão, generoso para o uso normal
  if (excedeuLimite(`nucleos:${missao.id}`, 600, 60_000)) return erro("Muitos pedidos. Aguarde um minuto.", 429);
  const corpo = await corpoJson(req);
  if (corpo === undefined) return erro("Corpo do pedido inválido.", 400);

  if (rota.tipo === "numeros") return receberNumeros(missao, corpo);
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
  if (!missao.fichaOnlineNoApp) {
    const daqui = await db.fichaOnline.count({ where: { missaoId: missao.id, contraSenha: { not: "" } } });
    if (daqui > 0) {
      return erro(`O ${missao.nome} tem ${daqui} ficha(s) online criada(s) no Quadrante. Migre-as para o app antes de usá-lo nesta missão.`, 409);
    }
  }
  const atuais = await db.fichaOnline.findMany({ where: { missaoId: missao.id }, select: { id: true, numero: true, nucleo: true, status: true } });
  const plano = planoNumeros(atuais, lidos.numeros);
  await db.$transaction(async (tx) => {
    if (!missao.fichaOnlineNoApp) await tx.missao.update({ where: { id: missao.id }, data: { fichaOnlineNoApp: true, fichaOnlinePublicada: false } });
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
  return json({ ok: true, liberadas, usadasNoPapel });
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

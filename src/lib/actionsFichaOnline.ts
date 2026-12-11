"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "./db";
import { requireUser } from "./auth";
import { exigirMissao } from "./autorizacao";
import { excedeuLimite, ipDoCliente, limparLimite } from "./rateLimit";
import { alertar } from "./notificacoes";
import { nucleoAceito } from "./nucleos";
import { lerSelfie, podeConferirFichaOnline } from "./selfie";
import { enviarPdfFichaOnline } from "./fichaOnlinePdf";
import { excluirFicha, marcarFichaDesistiu } from "./actions";
import { buscarCepServicos, cepDeTexto, type ResultadoCep } from "./cep";
import {
  conferirCpfPrefichas, cpfEmOutraFicha, fichaPelaContraSenha, gerarFichasOnline, lerDados, liberarNumeroOnline, novaContraSenha,
} from "./fichaOnline";
import {
  dadosParaNeocampista, intervaloValido, numeroFicha, podeEditar, validarFichaOnline, type DadosFichaOnline,
} from "./fichaOnlineRegras";

const texto = (formData: FormData, k: string) => String(formData.get(k) ?? "");
const ERRO_ACESSO = "Número da ficha ou contra-senha não confere. Confira com o seu núcleo.";

// ---------- público (/ficha/[slug]) ----------

export type AcessoFicha =
  | { ok: true; numero: number; contraSenha: string; status: string; dados: DadosFichaOnline | null; motivoDevolucao: string | null; temSelfie: boolean }
  | { ok?: false; error: string };

async function acessar(formData: FormData): Promise<{ error: string } | { ficha: NonNullable<Awaited<ReturnType<typeof fichaPelaContraSenha>>>; missao: { id: number; nome: string } }> {
  const missaoId = Number(formData.get("missaoId"));
  const numero = Number(texto(formData, "numero").replace(/\D/g, ""));
  const ip = await ipDoCliente();
  if (excedeuLimite(`fichaonline:ip:${ip}`, 30, 10 * 60_000)) return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  const missao = await db.missao.findUnique({ where: { id: missaoId }, select: { id: true, nome: true, fichaOnlinePublicada: true } });
  if (!missao) return { error: "Missão não encontrada." };
  if (!missao.fichaOnlinePublicada) return { error: "A ficha online está fechada no momento." };
  // por ficha: impede tentar contra-senhas de um mesmo número a partir de vários endereços
  const chaveFicha = `fichaonline:ficha:${missaoId}:${numero}`;
  if (excedeuLimite(chaveFicha, 10, 30 * 60_000)) return { error: "Muitas tentativas para esta ficha. Aguarde meia hora ou fale com o seu núcleo." };
  const ficha = await fichaPelaContraSenha(db, missaoId, numero, texto(formData, "contraSenha"));
  if (!ficha) return { error: ERRO_ACESSO };
  limparLimite(chaveFicha);
  // o número foi usado numa ficha de papel (ex.: a pessoa não conseguiu preencher pela internet)
  if (ficha.status === "DISPONIVEL" && (await db.neocampista.findUnique({ where: { missaoId_numero: { missaoId, numero } }, select: { id: true } }))) {
    return { error: "Este número já foi usado numa ficha de papel. Fale com o seu núcleo." };
  }
  return { ficha, missao };
}

export async function entrarFichaOnline(_prev: unknown, formData: FormData): Promise<AcessoFicha> {
  const r = await acessar(formData);
  if ("error" in r) return { error: r.error };
  const { ficha } = r;
  if (ficha.status === "CONFIRMADA") return { error: "Esta ficha já foi conferida e confirmada pela secretaria. Qualquer mudança, fale com o seu núcleo." };
  return {
    ok: true,
    numero: ficha.numero,
    contraSenha: ficha.contraSenha,
    status: ficha.status,
    dados: lerDados(ficha.dados),
    motivoDevolucao: ficha.status === "DEVOLVIDA" ? ficha.motivoDevolucao : null,
    temSelfie: Boolean(await db.fichaOnlineSelfie.findUnique({ where: { fichaId: ficha.id }, select: { fichaId: true } })),
  };
}

// busca de CEP para a ficha pública (sem login): só com a ficha online aberta e com limite por endereço
export async function buscarCepFichaOnline(missaoId: number, texto: string): Promise<ResultadoCep | { tipo: "invalido" }> {
  const cep = cepDeTexto(String(texto ?? ""));
  if (!cep) return { tipo: "invalido" };
  const ip = await ipDoCliente();
  if (excedeuLimite(`fichaonline:cep:${ip}`, 30, 10 * 60_000)) return { tipo: "falhou" };
  const missao = await db.missao.findUnique({ where: { id: Number(missaoId) || 0 }, select: { fichaOnlinePublicada: true } });
  if (!missao?.fichaOnlinePublicada) return { tipo: "falhou" };
  return buscarCepServicos(cep);
}

export type EnvioFicha = { ok: true; nome: string } | { ok?: false; error: string; erros?: Record<string, string> };

export async function enviarFichaOnline(_prev: unknown, formData: FormData): Promise<EnvioFicha> {
  const r = await acessar(formData);
  if ("error" in r) return { error: r.error };
  const { ficha, missao } = r;
  if (!podeEditar(ficha.status)) return { error: "Esta ficha já foi confirmada pela secretaria e não pode mais ser alterada." };

  const v = validarFichaOnline((k) => texto(formData, k));
  // selfie obrigatória: na primeira vez precisa vir; ao reenviar, só se quiser trocar
  const selfie = await lerSelfie(formData.get("selfie"));
  const jaTemSelfie = selfie.ok === null && Boolean(await db.fichaOnlineSelfie.findUnique({ where: { fichaId: ficha.id }, select: { fichaId: true } }));
  const erroSelfie = selfie.ok === false ? selfie.erro : selfie.ok === null && !jaTemSelfie ? "Envie a sua selfie." : null;
  if (!v.ok || erroSelfie) {
    return { error: "Confira os campos destacados.", erros: { ...(v.ok ? {} : v.erros), ...(erroSelfie ? { selfie: erroSelfie } : {}) } };
  }
  const d = v.dados;
  const outra = await cpfEmOutraFicha(db, missao.id, ficha.numero, d.cpf);
  if (outra !== null) return { error: `Este CPF já está na ficha nº ${numeroFicha(outra)} deste acampamento. Fale com o seu núcleo.`, erros: { cpf: "CPF já usado em outra ficha." } };

  const conferencia = await conferirCpfPrefichas(missao.id, d.cpf);
  const agora = new Date();
  if (selfie.ok) {
    await db.fichaOnlineSelfie.upsert({
      where: { fichaId: ficha.id },
      create: { fichaId: ficha.id, dados: selfie.jpeg },
      update: { dados: selfie.jpeg },
    });
  }
  await db.fichaOnline.update({
    where: { id: ficha.id },
    data: {
      status: "ENVIADA",
      nome: d.nome,
      cpf: d.cpf,
      celular: d.celular,
      dados: JSON.stringify(d),
      enviadaEm: agora,
      aceiteEm: agora,
      ipEnvio: (await ipDoCliente()).slice(0, 64),
      prefichas: JSON.stringify(conferencia),
      motivoDevolucao: null,
    },
  });
  revalidatePath("/fichas/online");
  after(() =>
    alertar(
      "quadrante",
      `📝 Ficha online nº ${numeroFicha(ficha.numero)} ${ficha.status === "DISPONIVEL" ? "recebida" : "reenviada"}`,
      `${d.nome} enviou a ficha de inscrição do ${missao.nome}. Aguardando a conferência da secretaria (Fichas online).`,
    ),
  );
  return { ok: true, nome: d.nome };
}

// ---------- equipe (Fichas › Fichas online) ----------
// criar as fichas (gerar e trocar contra-senhas, excluir número, abrir/fechar a ficha online) é só do SUPER;
// a conferência (confirmar ou devolver) é do SUPER, do ADMIN e da secretaria, nas missões a que têm acesso
const SO_SUPER = "Só o superadmin cria as fichas online e as contra-senhas.";
const SEM_CONFERENCIA = "Seu perfil não confere fichas online.";

// a ficha de Fichas (Neocampistas) criada na confirmação, se ainda existe (null se já foi apagada em Fichas)
async function neocampistaDaFichaOnline(ficha: { status: string; neocampistaId: number | null }) {
  if (ficha.status !== "CONFIRMADA" || !ficha.neocampistaId) return null;
  const n = await db.neocampista.findUnique({ where: { id: ficha.neocampistaId }, select: { id: true } });
  return n?.id ?? null;
}

async function fichaDaEquipe(id: number, soSuper: boolean) {
  const usuario = await requireUser();
  if (soSuper ? usuario.role !== "SUPER" : !podeConferirFichaOnline(usuario.role)) throw new Error(soSuper ? SO_SUPER : SEM_CONFERENCIA);
  const ficha = await db.fichaOnline.findUnique({ where: { id }, include: { missao: { select: { id: true, nome: true } } } });
  if (!ficha) throw new Error("Ficha não encontrada.");
  await exigirMissao(usuario, ficha.missaoId);
  return { usuario, ficha };
}

export async function publicarFichaOnlineAction(missaoId: number, publicar: boolean) {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER") return { error: SO_SUPER };
  await exigirMissao(usuario, missaoId);
  await db.missao.update({ where: { id: missaoId }, data: { fichaOnlinePublicada: publicar } });
  revalidatePath("/fichas/online");
  return { ok: true };
}

export async function gerarFichasOnlineAction(_prev: unknown, formData: FormData) {
  const usuario = await requireUser();
  if (usuario.role !== "SUPER") return { error: SO_SUPER };
  const missaoId = Number(formData.get("missaoId"));
  await exigirMissao(usuario, missaoId);
  const de = Number(formData.get("de"));
  const ate = Number(formData.get("ate"));
  const erro = intervaloValido(de, ate);
  if (erro) return { error: erro };
  const nucleo = texto(formData, "nucleo").trim();
  if (nucleo && !nucleoAceito(nucleo)) return { error: "Escolha o núcleo na lista." };
  const r = await gerarFichasOnline(db, missaoId, de, ate, nucleo || null);
  revalidatePath("/fichas/online");
  return {
    ok: true,
    mensagem:
      `${r.criadas} ${r.criadas === 1 ? "ficha criada" : "fichas criadas"} com contra-senha` +
      (r.jaExistiam ? ` (${r.jaExistiam} ${r.jaExistiam === 1 ? "número já existia e ficou" : "números já existiam e ficaram"} como estava).` : "."),
  };
}

export async function novaContraSenhaAction(formData: FormData) {
  const { ficha } = await fichaDaEquipe(Number(formData.get("id")), true);
  if (ficha.status === "CONFIRMADA") throw new Error("Ficha já confirmada.");
  await db.fichaOnline.update({ where: { id: ficha.id }, data: { contraSenha: novaContraSenha() } });
  revalidatePath("/fichas/online");
}

export async function excluirFichaOnlineAction(formData: FormData) {
  const { ficha } = await fichaDaEquipe(Number(formData.get("id")), true);
  if (ficha.status !== "DISPONIVEL") throw new Error("Só dá para excluir número que ninguém preencheu.");
  await db.fichaOnline.delete({ where: { id: ficha.id } });
  revalidatePath("/fichas/online");
}

// confirmar: a ficha vira (ou atualiza) o neocampista de mesmo número em Fichas
export async function confirmarFichaOnlineAction(id: number, nucleoEscolhido: string) {
  const { usuario, ficha } = await fichaDaEquipe(id, false);
  if (ficha.status !== "ENVIADA") return { error: "Só dá para confirmar uma ficha enviada e ainda não conferida." };
  const d = lerDados(ficha.dados);
  if (!d) return { error: "Ficha sem dados." };
  const nucleo = (nucleoEscolhido || ficha.nucleo || "").trim();
  if (!nucleoAceito(nucleo, ficha.nucleo)) return { error: "Escolha o núcleo da ficha." };
  const outra = await cpfEmOutraFicha(db, ficha.missaoId, ficha.numero, d.cpf);
  if (outra !== null) return { error: `Este CPF já está na ficha nº ${numeroFicha(outra)}. Confira antes de confirmar.` };
  const existente = await db.neocampista.findUnique({ where: { missaoId_numero: { missaoId: ficha.missaoId, numero: ficha.numero } } });
  // já existe ficha (de papel) com esse número: só atualiza se for a mesma pessoa (mesmo CPF); nunca sobrescreve outra
  if (existente && existente.id !== ficha.neocampistaId && (existente.cpf ?? "").replace(/\D/g, "") !== d.cpf) {
    return { error: `Já existe a ficha nº ${numeroFicha(ficha.numero)} de ${existente.nome} em Fichas (papel), com outro CPF. Confira o número antes de confirmar.` };
  }
  const campos = { ...dadosParaNeocampista(d), nucleo, observacao: existente?.observacao ?? "Ficha online" };
  const neo = existente
    ? await db.neocampista.update({ where: { id: existente.id }, data: campos })
    : await db.neocampista.create({ data: { missaoId: ficha.missaoId, numero: ficha.numero, situacao: "PENDENTE", ...campos } });
  await db.fichaOnline.update({
    where: { id: ficha.id },
    data: { status: "CONFIRMADA", nucleo, confirmadaEm: new Date(), confirmadaPor: usuario.nome, neocampistaId: neo.id },
  });
  revalidatePath("/fichas/online");
  revalidatePath("/fichas");
  // PDF da ficha (com a selfie) no OneDrive, no mesmo padrão da ficha preenchida das fichas de papel
  after(() => enviarPdfFichaOnline(ficha.id).then(() => undefined, () => undefined));
  return { ok: true, neocampistaId: neo.id };
}

export async function devolverFichaOnlineAction(id: number, motivo: string) {
  const { ficha } = await fichaDaEquipe(id, false);
  if (ficha.status !== "ENVIADA") return { error: "Só dá para devolver uma ficha enviada e ainda não conferida." };
  const m = motivo.trim().slice(0, 500);
  if (!m) return { error: "Escreva o que precisa ser corrigido." };
  await db.fichaOnline.update({ where: { id: ficha.id }, data: { status: "DEVOLVIDA", motivoDevolucao: m } });
  revalidatePath("/fichas/online");
  return { ok: true };
}

// desistiu (antes ou depois da conferência): registra a desistência e libera
// o número com a mesma contra-senha, para o núcleo entregar o mesmo cartão a quem for no lugar
export async function desistiuFichaOnlineAction(id: number, motivoBruto: string) {
  const { usuario, ficha } = await fichaDaEquipe(id, false);
  if (ficha.status === "DISPONIVEL") return { error: "Esta ficha ainda não foi preenchida." };
  // já confirmada e ainda em Fichas: a desistência é a de Fichas (apaga a ficha lá e libera o nº aqui)
  const neo = await neocampistaDaFichaOnline(ficha);
  if (neo) {
    const r = await marcarFichaDesistiu(neo, motivoBruto);
    if (r.erro) return { error: r.erro };
    revalidatePath("/fichas/online");
    return { ok: true };
  }
  const motivo = String(motivoBruto ?? "").trim().replace(/\s+/g, " ");
  if (motivo.length < 3) return { error: "Escreva o motivo da desistência." };
  if (motivo.length > 500) return { error: "O motivo pode ter no máximo 500 caracteres." };
  await db.$transaction(async (tx) => {
    await tx.desistenciaNeocampista.create({
      data: {
        missaoId: ficha.missaoId,
        numero: ficha.numero,
        nucleo: ficha.nucleo ?? "—",
        nome: ficha.nome ?? "(sem nome)",
        cpf: ficha.cpf,
        celular: ficha.celular,
        motivo: `${motivo} (ficha online${ficha.status === "CONFIRMADA" ? "" : ", antes da conferência"})`,
        desistiuPor: usuario.nome,
      },
    });
    await liberarNumeroOnline(tx, ficha.missaoId, ficha.numero);
  });
  revalidatePath("/fichas/online");
  revalidatePath("/fichas");
  return { ok: true };
}

// apagar o preenchimento / excluir (teste, envio por engano, ficha a descartar): a ficha volta em branco com a mesma
// contra-senha, sem registrar desistência. Já confirmada: a ficha de Fichas (Neocampistas) ligada a ela é excluída junto.
export async function apagarPreenchimentoFichaOnlineAction(id: number) {
  const { ficha } = await fichaDaEquipe(id, false);
  if (ficha.status === "DISPONIVEL") return { error: "Esta ficha ainda não foi preenchida." };
  // já confirmada e ainda em Fichas: exclui a ficha lá também (mesma regra e permissão do Excluir de Fichas)
  const neo = await neocampistaDaFichaOnline(ficha);
  if (neo) {
    const fd = new FormData();
    fd.set("id", String(neo));
    await excluirFicha(fd);
  }
  await db.$transaction((tx) => liberarNumeroOnline(tx, ficha.missaoId, ficha.numero));
  revalidatePath("/fichas/online");
  return { ok: true };
}

// envia (de novo) o PDF da ficha online ao OneDrive — botão na ficha, para quando o envio automático falhou
export async function enviarPdfFichaOnlineAction(id: number) {
  await fichaDaEquipe(id, false);
  const r = await enviarPdfFichaOnline(id);
  revalidatePath("/fichas");
  return r.ok ? { ok: true } : { error: r.erro };
}

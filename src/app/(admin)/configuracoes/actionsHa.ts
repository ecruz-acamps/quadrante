"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { chamarHa, ErroHa } from "@/lib/auxiliarHa";
import { validarConfigHa } from "@/lib/haConfig";

// valores: o que foi enviado, para o formulário não voltar vazio depois de um erro (o React limpa o form ao enviar)
export type EstadoConfigHa = { erro?: string; ok?: string; valores?: Record<string, string> };

const CAMPOS = ["papel", "esteNome", "outroNome", "outroIp", "endereco", "webhook", "sshPorta", "chaveOutro", "trocaAutomatica"] as const;

export async function configurarHaAction(_prev: unknown, fd: FormData): Promise<EstadoConfigHa> {
  await requireRole("SUPER");
  const campo = (k: string) => String(fd.get(k) ?? "");
  const valores = Object.fromEntries(CAMPOS.map((k) => [k, campo(k)]));
  const v = validarConfigHa({
    papel: campo("papel"),
    esteNome: campo("esteNome"),
    outroNome: campo("outroNome"),
    outroIp: campo("outroIp"),
    endereco: campo("endereco"),
    webhook: campo("webhook"),
    sshPorta: campo("sshPorta"),
    chaveOutro: campo("chaveOutro"),
    trocaAutomatica: campo("trocaAutomatica") === "1",
  });
  if ("erro" in v) return { erro: v.erro, valores };
  try {
    await chamarHa("configurar-app", v.linhas);
  } catch (err) {
    if (err instanceof ErroHa) return { erro: err.message, valores };
    console.error("Erro inesperado ao configurar a alta disponibilidade:", err instanceof Error ? err.name : "desconhecido");
    return { erro: "Não foi possível configurar. Veja /var/log/quadrante/ha.log no servidor.", valores };
  }
  revalidatePath("/configuracoes");
  return campo("papel") === "reserva"
    ? { ok: "Configurado como RESERVA. Em cerca de 20 segundos o sistema neste servidor para: daqui para frente ele só recebe a réplica. Use o sistema pelo endereço de sempre (o ativo)." }
    : { ok: "Configurado como ATIVO. Em cerca de 1 minuto a réplica começa (configure também a reserva, se ainda não configurou)." };
}

export async function desativarHaAction(): Promise<EstadoConfigHa> {
  await requireRole("SUPER");
  try {
    await chamarHa("desativar");
  } catch (err) {
    return { erro: err instanceof ErroHa ? err.message : "Não foi possível desativar." };
  }
  revalidatePath("/configuracoes");
  return { ok: "Alta disponibilidade desativada: este servidor voltou a ser um servidor único." };
}

// Troca planejada (manutenção): pede à reserva que assuma. O sistema daqui para em seguida; a página cai e volta
// servida pelo outro servidor no mesmo endereço.
export async function alternarServidorAction(): Promise<EstadoConfigHa> {
  await requireRole("SUPER");
  try {
    await chamarHa("alternar");
  } catch (err) {
    return { erro: err instanceof ErroHa ? err.message : "Não foi possível pedir a troca." };
  }
  return {
    ok: "Pedido enviado. Em até 1–2 minutos o outro servidor assume e o sistema fica fora do ar por cerca de 1 minuto. Esta página vai cair: recarregue em seguida (é o mesmo endereço). Chega um aviso no celular quando terminar.",
  };
}

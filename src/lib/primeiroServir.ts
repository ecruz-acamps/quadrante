// Primeiro servir: quem nunca serviu em outra missão é recomendado para a Evangelização (alerta, não bloqueia).
import { SETOR_EVANGELIZACAO } from "./coordenador";

export const ALERTA_PRIMEIRO_SERVIR =
  "É o primeiro servir desta pessoa: recomendamos que ela sirva na Evangelização.";

// nunca serviu = nenhum registro ATIVO em outra missão (recusou ou desistiu não conta)
export function ehPrimeiroServir(registros: { missaoId: number; status: string }[], missaoId: number): boolean {
  return !registros.some((r) => r.missaoId !== missaoId && r.status === "ATIVO");
}

export const recomendarEvangelizacao = (primeiroServir: boolean, setor: string) => primeiroServir && !!setor && setor !== SETOR_EVANGELIZACAO;

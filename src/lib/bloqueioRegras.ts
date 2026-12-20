// Bloqueio para sempre: regras puras (sem banco), testadas em bloqueioRegras.test.ts.
// Diferente da geladeira (prazo, e o código de liberação do Discord passa por cima), o bloqueio não tem prazo nem
// liberação: a pessoa não entra como servo em nenhuma missão até o SUPER desbloquear.

export const podeBloquear = (role: string) => role === "SUPER";
// o motivo, como na geladeira: SUPER e ADMIN veem; os demais (coordenador, secretaria) veem só o aviso
export const podeVerMotivoBloqueio = (role: string) => role === "SUPER" || role === "ADMIN";

export function validarMotivoBloqueio(bruto: unknown): { motivo: string } | { erro: string } {
  const motivo = String(bruto ?? "").trim().replace(/\s+/g, " ");
  if (motivo.length < 3) return { erro: "Escreva o motivo do bloqueio." };
  if (motivo.length > 1000) return { erro: "O motivo pode ter no máximo 1000 caracteres." };
  return { motivo };
}

// mensagem de quando alguém tenta colocar a pessoa bloqueada como servo
export function mensagemBloqueio(b: { nome?: string; motivo: string | null }, role: string): string {
  const quem = b.nome ? `${b.nome} está bloqueado(a)` : "Esta pessoa está bloqueada";
  const motivo = podeVerMotivoBloqueio(role) && b.motivo ? ` Motivo: ${b.motivo}.` : "";
  return `⛔ ${quem} e não pode mais servir em nenhuma missão.${motivo} Só o SUPER desbloqueia (na ficha da pessoa, em Pessoas).`;
}

const soDigitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");
const nomeComparavel = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();

// pessoa bloqueada com este CPF (11 dígitos) ou exatamente este nome: impede escapar do bloqueio cadastrando de novo
export function bloqueadaPorCpfOuNome<T extends { cpf: string | null; nome: string }>(bloqueadas: T[], cpf: string | null | undefined, nome: string): T | null {
  const alvo = soDigitos(cpf);
  const n = nomeComparavel(nome);
  return bloqueadas.find((p) => (alvo.length === 11 && soDigitos(p.cpf) === alvo) || nomeComparavel(p.nome) === n) ?? null;
}

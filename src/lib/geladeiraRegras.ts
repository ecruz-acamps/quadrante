// Geladeira: regras puras (sem banco), testadas em geladeiraRegras.test.ts.

export const MENSAGEM_DIRETOR = "Para adicionar este servo, consulte o diretor espiritual para ver o motivo da não permissão.";

// hoje no fuso de Brasília, AAAA-MM-DD
export function hojeSP(agora = new Date()): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

// "2027-06-30" → "30/06/2027"
export const dataBR = (iso: string) => iso.split("-").reverse().join("/");

type Registro = { ate: string; retiradaEm: Date | null };

// vale enquanto não foi retirada e "ate" (último dia) não passou
export const geladeiraVale = (g: Registro, hoje: string) => g.retiradaEm == null && g.ate >= hoje;

export function geladeiraAtiva<T extends Registro>(registros: T[], hoje: string): T | null {
  return registros.filter((g) => geladeiraVale(g, hoje)).sort((a, b) => b.ate.localeCompare(a.ate))[0] ?? null;
}

// quem vê o motivo: SUPER e ADMIN; os demais (coordenador, secretaria) veem só a mensagem do diretor espiritual
export const podeVerMotivoGeladeira = (role: string) => role === "SUPER" || role === "ADMIN";
export const podeColocarNaGeladeira = podeVerMotivoGeladeira;
export const podeTirarDaGeladeira = (role: string) => role === "SUPER";

export function validarGeladeira(
  entrada: { ate: string; motivo: string; solicitadoPor: string },
  hoje: string,
): { erro: string } | { ate: string; motivo: string; solicitadoPor: string } {
  const ate = String(entrada.ate ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ate) || Number.isNaN(Date.parse(`${ate}T12:00:00Z`))) return { erro: "Escolha até quando a pessoa fica na geladeira." };
  if (ate < hoje) return { erro: "A data final não pode ser no passado." };
  const limite = `${Number(hoje.slice(0, 4)) + 10}${hoje.slice(4)}`;
  if (ate > limite) return { erro: "A data final pode ser no máximo daqui a 10 anos." };
  const motivo = String(entrada.motivo ?? "").trim().replace(/\s+/g, " ");
  if (motivo.length < 3) return { erro: "Escreva o motivo." };
  if (motivo.length > 1000) return { erro: "O motivo pode ter no máximo 1000 caracteres." };
  const solicitadoPor = String(entrada.solicitadoPor ?? "").trim().replace(/\s+/g, " ");
  if (solicitadoPor.length < 3) return { erro: "Escreva quem solicitou a inclusão na geladeira." };
  if (solicitadoPor.length > 150) return { erro: "Quem solicitou pode ter no máximo 150 caracteres." };
  return { ate, motivo, solicitadoPor };
}

// texto do bloqueio: com o motivo para SUPER/ADMIN, a mensagem do diretor espiritual para os demais
export function textoGeladeira(g: { ate: string; motivo: string | null }): string {
  return `Na geladeira até ${dataBR(g.ate)}. ${g.motivo ? `Motivo: ${g.motivo}` : MENSAGEM_DIRETOR}`;
}

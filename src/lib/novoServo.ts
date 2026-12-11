// "Novo servo" (cadastro de pessoa nova direto no quadrante) só para padres e pregador; os demais servos entram
// escolhidos entre quem já está cadastrado (Adicionar servo) ou pela Inscrição de servos
export const SETORES_NOVO_SERVO = ["DIRETOR ESPIRITUAL", "CONDUÇÃO/PREGADOR"] as const;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
const PERMITIDOS = new Set(SETORES_NOVO_SERVO.map(norm));

export function setorPermiteNovoServo(setor: string | null | undefined): boolean {
  return !!setor && PERMITIDOS.has(norm(setor));
}

export const MSG_NOVO_SERVO =
  "O Novo servo é só para padres (DIRETOR ESPIRITUAL) e pregador (CONDUÇÃO/PREGADOR). Os demais entram pelo Adicionar servo do setor, escolhendo quem já está cadastrado, ou pela Inscrição de servos.";

// pessoa cadastrada pelo Novo servo (somentePadrePregador) só entra em DIRETOR ESPIRITUAL ou CONDUÇÃO/PREGADOR:
// fecha a volta de cadastrar alguém como padre e depois mover, editar ou readicionar em outro setor. O SUPER libera.
export function podeEstarNoSetor(pessoa: { somentePadrePregador: boolean }, setor: string, role: string): boolean {
  return !pessoa.somentePadrePregador || setorPermiteNovoServo(setor) || role === "SUPER";
}

export const msgSoPadrePregador = (nome: string) =>
  `${nome} foi cadastrado(a) pelo Novo servo como padre ou pregador e só pode ficar em DIRETOR ESPIRITUAL ou CONDUÇÃO/PREGADOR. Para outro setor, fale com o superadmin.`;

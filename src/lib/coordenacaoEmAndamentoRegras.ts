// Alerta de coordenação: quem é COORDENADOR de um setor (ou está no setor COORDENADORES DA MISSÃO) e
// ainda serve em outra missão em andamento (não encerrada no Início). Não bloqueia: só recomenda outro servo.
// Puro (sem banco), testado em coordenacaoEmAndamento.test.ts.
import { SETOR_COORDENACAO_MISSAO } from "./relatorioCoordenacao";

export function ehCoordenacao(servo: { setor: string; funcao: string }): boolean {
  return servo.funcao === "COORDENADOR" || servo.setor.trim().toUpperCase() === SETOR_COORDENACAO_MISSAO;
}

const lista = (nomes: string[]) =>
  nomes.length <= 1 ? (nomes[0] ?? "") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;

export function mensagemCoordenacaoEmAndamento(nome: string, missoes: string[]): string {
  const onde = missoes.length === 1 ? `na missão ${missoes[0]}, que ainda está em andamento` : `nas missões ${lista(missoes)}, que ainda estão em andamento`;
  return (
    `“A messe é grande, mas os operários são poucos” (Lc 10,2). ${nome} já está servindo ${onde}. ` +
    "Para que cada servo possa se doar por inteiro e novos irmãos floresçam no serviço, " +
    "recomendamos confiar esta coordenação a outro servo."
  );
}

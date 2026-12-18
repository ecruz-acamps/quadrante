// Ordem dos servos dentro de cada setor (Quadrante de Servos, Meu setor, exportações e Formação):
// primeiro a função (COORDENADOR -> AUXILIAR -> APOIO -> INTEGRANTE), depois a ordem escolhida com as setas.
// Quem ainda não tem ordem (setor nunca reordenado, ou servo que acabou de entrar) vem depois, em ordem alfabética.
import { FUNCOES } from "./constants";

type ServoOrdenavel = { id: number; funcao: string; ordem: number | null; pessoa: { nome: string } };

const idxFuncao = (f: string) => {
  const i = FUNCOES.indexOf(f);
  return i === -1 ? FUNCOES.length : i;
};

export function compararServos(a: ServoOrdenavel, b: ServoOrdenavel): number {
  return (
    idxFuncao(a.funcao) - idxFuncao(b.funcao) ||
    (a.ordem ?? Number.MAX_SAFE_INTEGER) - (b.ordem ?? Number.MAX_SAFE_INTEGER) ||
    a.pessoa.nome.localeCompare(b.pessoa.nome, "pt-BR")
  );
}

// Sobe ou desce um servo uma posição, dentro da mesma função do setor. Recebe todos os servos do setor e devolve a
// nova ordem de todos (1, 2, 3…), para gravar; null quando não há para onde mover (já é o primeiro/último).
export function moverNaOrdem<T extends ServoOrdenavel>(setor: T[], servoId: number, direcao: "subir" | "descer"): { id: number; ordem: number }[] | null {
  const lista = [...setor].sort(compararServos);
  const i = lista.findIndex((s) => s.id === servoId);
  if (i === -1) return null;
  const j = direcao === "subir" ? i - 1 : i + 1;
  if (j < 0 || j >= lista.length || idxFuncao(lista[j].funcao) !== idxFuncao(lista[i].funcao)) return null;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return lista.map((s, k) => ({ id: s.id, ordem: k + 1 }));
}

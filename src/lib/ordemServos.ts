// Ordem dos servos dentro de cada setor (Quadrante de Servos, Meu setor, exportações e Formação):
// primeiro a função (COORDENADOR -> AUXILIAR -> APOIO -> INTEGRANTE), depois a ordem escolhida com as setas.
// Quem ainda não tem ordem (setor nunca reordenado, ou servo que acabou de entrar) vem depois, em ordem alfabética.
// Quem já deu "Sim" (ATIVO e confirmado pelo coordenador) sobe para o topo da sua função, em ordem alfabética: as
// setas valem só para quem ainda vai ser chamado.
import { FUNCOES } from "./constants";

type ServoOrdenavel = {
  id: number;
  funcao: string;
  ordem: number | null;
  confirmado?: boolean;
  status?: string;
  pessoa: { nome: string };
};

export const deuSim = (s: ServoOrdenavel) => !!s.confirmado && (s.status ?? "ATIVO") === "ATIVO";

// dois servos vizinhos que as setas podem trocar: mesma função e nenhum dos dois já deu "Sim"
export const trocaveis = (a: ServoOrdenavel, b: ServoOrdenavel) =>
  !deuSim(a) && !deuSim(b) && idxFuncao(a.funcao) === idxFuncao(b.funcao);

const idxFuncao = (f: string) => {
  const i = FUNCOES.indexOf(f);
  return i === -1 ? FUNCOES.length : i;
};

export function compararServos(a: ServoOrdenavel, b: ServoOrdenavel): number {
  return (
    idxFuncao(a.funcao) - idxFuncao(b.funcao) ||
    Number(deuSim(b)) - Number(deuSim(a)) ||
    (deuSim(a) ? a.pessoa.nome.localeCompare(b.pessoa.nome, "pt-BR") : 0) ||
    (a.ordem ?? Number.MAX_SAFE_INTEGER) - (b.ordem ?? Number.MAX_SAFE_INTEGER) ||
    a.pessoa.nome.localeCompare(b.pessoa.nome, "pt-BR")
  );
}

// Sobe ou desce um servo uma posição, dentro da mesma função do setor (só entre quem ainda não deu "Sim"). Recebe todos os servos do setor e devolve a
// nova ordem de todos (1, 2, 3…), para gravar; null quando não há para onde mover (já é o primeiro/último).
export function moverNaOrdem<T extends ServoOrdenavel>(setor: T[], servoId: number, direcao: "subir" | "descer"): { id: number; ordem: number }[] | null {
  const lista = [...setor].sort(compararServos);
  const i = lista.findIndex((s) => s.id === servoId);
  if (i === -1) return null;
  const j = direcao === "subir" ? i - 1 : i + 1;
  if (j < 0 || j >= lista.length || !trocaveis(lista[i], lista[j])) return null;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return lista.map((s, k) => ({ id: s.id, ordem: k + 1 }));
}

// Controle por núcleo: quantas fichas cada núcleo recebeu x quantas já foram cadastradas no sistema.
// Com o app dos núcleos, "recebeu" é quantos números o app tem para o núcleo (fichas online e de papel, cadastradas lá);
// sem ele (missões antigas, só com ficha de papel), é o número digitado na tela.
import { NUCLEOS } from "./nucleos";

export type LinhaNucleo = {
  nucleo: string;
  recebidas: number;
  cadastradas: number;
  faltam: number; // recebidas - cadastradas, nunca negativo
  aMais: number; // cadastradas além das recebidas (provável núcleo errado numa ficha, ou recebidas a atualizar)
  foraDaLista: boolean; // núcleo antigo, que aparece só porque há fichas com ele
  aConferir: number; // fichas online preenchidas e ainda não confirmadas (enviadas ou devolvidas)
};

export function resumoNucleos(recebidas: Map<string, number>, cadastradas: Map<string, number>, aConferir = new Map<string, number>()) {
  const oficial = (n: string) => (NUCLEOS as readonly string[]).includes(n);
  const extras = new Set([...cadastradas.keys(), ...recebidas.keys(), ...aConferir.keys()].filter((n) => !oficial(n)));
  const nomes = [...NUCLEOS, ...[...extras].sort()];
  const linhas: LinhaNucleo[] = nomes.map((nucleo) => {
    const r = recebidas.get(nucleo) ?? 0;
    const c = cadastradas.get(nucleo) ?? 0;
    return {
      nucleo, recebidas: r, cadastradas: c, faltam: Math.max(r - c, 0), aMais: Math.max(c - r, 0),
      foraDaLista: !oficial(nucleo), aConferir: aConferir.get(nucleo) ?? 0,
    };
  });
  const soma = (k: "recebidas" | "cadastradas" | "faltam" | "aMais" | "aConferir") => linhas.reduce((n, l) => n + l[k], 0);
  return {
    linhas,
    total: { recebidas: soma("recebidas"), cadastradas: soma("cadastradas"), faltam: soma("faltam"), aMais: soma("aMais"), aConferir: soma("aConferir") },
  };
}

// Fichas de neocampistas por sexo: filtro da lista (Masculino / Feminino) e a impressão dos nomes em ordem
// alfabética, separados por sexo. Módulo puro.

export const SEXOS = [
  { valor: "MASCULINO", rotulo: "Masculino" },
  { valor: "FEMININO", rotulo: "Feminino" },
] as const;
export type Sexo = (typeof SEXOS)[number]["valor"];

// valor do ?sexo= da página; qualquer outra coisa = todos
export function lerSexo(v: string | undefined): Sexo | null {
  return SEXOS.find((s) => s.valor === v)?.valor ?? null;
}

const porNome = <T extends { nome: string }>(a: T, b: T) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });

// separa em masculino, feminino e sem sexo informado, cada grupo em ordem alfabética
export function separarPorSexo<T extends { nome: string; sexo: string | null }>(fichas: T[]) {
  return {
    MASCULINO: fichas.filter((f) => f.sexo === "MASCULINO").sort(porNome),
    FEMININO: fichas.filter((f) => f.sexo === "FEMININO").sort(porNome),
    semSexo: fichas.filter((f) => f.sexo !== "MASCULINO" && f.sexo !== "FEMININO").sort(porNome),
  };
}

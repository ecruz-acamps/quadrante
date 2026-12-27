// Etiquetas das camisetas dos neocampistas (para colar nas camisetas da missa de encerramento): modelos de folha
// adesiva (medidas em mm, como na caixa da Pimaco), a ordem das etiquetas e a divisão em folhas. Módulo puro.

export type ModeloEtiqueta = {
  id: string;
  nome: string;
  papel: "A4" | "Carta";
  larguraPapel: number;
  alturaPapel: number;
  colunas: number;
  linhas: number;
  largura: number; // de uma etiqueta
  altura: number;
  margemTopo: number;
  margemEsquerda: number;
  passoH: number; // distância entre o início de uma coluna e o da próxima (largura + espaço)
  passoV: number;
};

export const MODELOS_ETIQUETA: ModeloEtiqueta[] = [
  { id: "A4263", nome: "Pimaco A4263 (A4, 14 por folha, 99 × 38,1 mm)", papel: "A4", larguraPapel: 210, alturaPapel: 297, colunas: 2, linhas: 7, largura: 99, altura: 38.1, margemTopo: 15.15, margemEsquerda: 4.65, passoH: 101.6, passoV: 38.1 },
  { id: "A4256", nome: "Pimaco A4256 (A4, 33 por folha, 63,5 × 25,4 mm)", papel: "A4", larguraPapel: 210, alturaPapel: 297, colunas: 3, linhas: 11, largura: 63.5, altura: 25.4, margemTopo: 8.8, margemEsquerda: 7.2, passoH: 66, passoV: 25.4 },
  { id: "6180", nome: "Pimaco 6180 (Carta, 30 por folha, 66,7 × 25,4 mm)", papel: "Carta", larguraPapel: 215.9, alturaPapel: 279.4, colunas: 3, linhas: 10, largura: 66.7, altura: 25.4, margemTopo: 12.7, margemEsquerda: 4.8, passoH: 69.8, passoV: 25.4 },
];

export function lerModelo(id: string | undefined): ModeloEtiqueta {
  return MODELOS_ETIQUETA.find((m) => m.id === id) ?? MODELOS_ETIQUETA[0];
}

export const porFolha = (m: ModeloEtiqueta) => m.colunas * m.linhas;

// "começar na etiqueta nº" (folha já usada em parte): de 1 até o total da folha
export function lerPular(v: string | undefined, m: ModeloEtiqueta): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= porFolha(m) ? n - 1 : 0;
}

// por tribo (na ordem dada; sem tribo no fim) e, dentro dela, em ordem alfabética: na entrega, cada tribo recebe
// as suas camisetas juntas
export function ordenarEtiquetas<T extends { nome: string; tribo: string | null }>(itens: T[], ordemTribos: string[]): T[] {
  const pos = (t: string | null) => (t == null ? Number.MAX_SAFE_INTEGER : (ordemTribos.indexOf(t) + 1 || ordemTribos.length + 1));
  return [...itens].sort((a, b) => pos(a.tribo) - pos(b.tribo) || a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
}

// folhas de etiquetas: as primeiras `pular` posições da primeira folha ficam vazias (null)
export function emFolhas<T>(itens: T[], m: ModeloEtiqueta, pular = 0): (T | null)[][] {
  const n = porFolha(m);
  const todas: (T | null)[] = [...Array<null>(pular).fill(null), ...itens];
  const folhas: (T | null)[][] = [];
  for (let i = 0; i < todas.length; i += n) folhas.push(todas.slice(i, i + n));
  return folhas;
}

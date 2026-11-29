// Integração com o sistema de pré-fichas: partes puras (sem banco nem rede), testadas em prefichasDados.test.ts.

export type RelatorioPrefichas = {
  acampamento: string;
  tiradosDaFila: { cpf: string; nome: string }[];
  triboAtualizada: { cpf: string; nome: string; tribo: string | null }[];
  semMudanca: number;
  voltaramParaFila: { cpf: string; nome: string }[];
  naoEncontrados: { cpf: string; nome: string }[];
  cpfInvalido: { nome: string }[];
  tribosDesconhecidas: string[];
};

// Endereço do sistema de pré-fichas: https (ou http na rede local/VPN), sem caminho
export function validarUrlPrefichas(texto: string): { url: string } | { erro: string } {
  const bruto = texto.trim();
  if (!bruto) return { erro: "Informe o endereço do sistema de pré-fichas." };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(bruto) && !/^https?:\/\//i.test(bruto)) return { erro: "Use um endereço http:// ou https://." };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(bruto) ? bruto : `https://${bruto}`);
  } catch {
    return { erro: "Endereço inválido. Ex.: https://prefichas.seudominio.com.br" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { erro: "Use um endereço http:// ou https://." };
  if (u.username || u.password) return { erro: "Não coloque usuário e senha no endereço." };
  return { url: `${u.protocol}//${u.host}` };
}

export const chaveValida = (chave: string) => /^pfq_[A-Za-z0-9_-]{40}$/.test(chave.trim());

// missão do Quadrante → acampamento nas pré-fichas ("ano" é o número da edição, ex.: 23)
export function dadosAcampamento(m: { tipo: string; ano: number; dataInicio: string | null; dataFim: string | null }) {
  return {
    numero: m.ano,
    modalidade: m.tipo.toLowerCase(),
    data_inicio: m.dataInicio || null,
    data_fim: m.dataFim || null,
  };
}

// neocampistas da missão → lista enviada no "Liberar Evangelização"
export function participantesDaMissao(fichas: { nome: string; cpf: string | null; tribo: { nome: string } | null }[]) {
  return fichas.map((f) => ({ cpf: f.cpf ?? "", nome: f.nome, tribo: f.tribo?.nome ?? null }));
}

export function lerRelatorio(json: string | null): RelatorioPrefichas | null {
  if (!json) return null;
  try {
    const r = JSON.parse(json) as RelatorioPrefichas;
    return r && Array.isArray(r.tiradosDaFila) ? r : null;
  } catch {
    return null;
  }
}

// "48 tirados da fila · 2 com tribo atualizada · 3 CPFs não encontrados"
export function resumoRelatorio(r: RelatorioPrefichas): string {
  const partes = [`${r.tiradosDaFila.length} tirado(s) da fila`];
  if (r.triboAtualizada.length) partes.push(`${r.triboAtualizada.length} com tribo atualizada`);
  if (r.semMudanca) partes.push(`${r.semMudanca} já registrado(s)`);
  if (r.voltaramParaFila.length) partes.push(`${r.voltaramParaFila.length} voltou(aram) para a fila`);
  if (r.naoEncontrados.length) partes.push(`${r.naoEncontrados.length} CPF(s) não encontrado(s)`);
  if (r.cpfInvalido.length) partes.push(`${r.cpfInvalido.length} sem CPF válido`);
  return partes.join(" · ");
}

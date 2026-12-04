// Relatório de coordenação: quem já foi coordenador, auxiliar ou apoio, (1) da missão (setor COORDENADORES DA
// MISSÃO) e (2) dos demais setores, em todas as missões. Só conta quem serviu de fato (servo ATIVO).
// Puro (sem banco), testado em relatorioCoordenacao.test.ts.

export const SETOR_COORDENACAO_MISSAO = "COORDENADORES DA MISSÃO";
export const FUNCOES_COORDENACAO = ["COORDENADOR", "AUXILIAR", "APOIO"] as const;
export type FuncaoCoordenacao = (typeof FUNCOES_COORDENACAO)[number];

export type Participacao = {
  pessoaId: number;
  nome: string;
  missaoId: number;
  missaoNome: string;
  missaoTipo: string;
  anoCalendario: number | null;
  mes: number | null;
  setor: string;
  funcao: string;
};

export type Filtros = { tipo?: string; setor?: string; funcao?: string; q?: string };

export type LinhaRelatorio = {
  pessoaId: number;
  nome: string;
  total: number;
  porFuncao: Record<FuncaoCoordenacao, number>;
  vezes: { missaoId: number; missaoNome: string; setor: string; funcao: FuncaoCoordenacao }[]; // da mais antiga à mais recente
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const edicao = (nome: string) => Number(nome.trim().match(/^(\d+)/)?.[1] ?? Number.MAX_SAFE_INTEGER);

// ordem no tempo: ano e mês quando a missão tem; senão o número da edição
function ordemMissao(a: Participacao, b: Participacao) {
  const ta = a.anoCalendario != null ? a.anoCalendario * 12 + (a.mes ?? 0) : null;
  const tb = b.anoCalendario != null ? b.anoCalendario * 12 + (b.mes ?? 0) : null;
  if (ta != null && tb != null && ta !== tb) return ta - tb;
  return edicao(a.missaoNome) - edicao(b.missaoNome) || a.missaoId - b.missaoId;
}

const ehFuncaoCoordenacao = (f: string): f is FuncaoCoordenacao => (FUNCOES_COORDENACAO as readonly string[]).includes(f);

function agrupar(parts: Participacao[]): LinhaRelatorio[] {
  const porPessoa = new Map<number, LinhaRelatorio>();
  for (const p of [...parts].sort(ordemMissao)) {
    if (!ehFuncaoCoordenacao(p.funcao)) continue;
    let l = porPessoa.get(p.pessoaId);
    if (!l) {
      l = { pessoaId: p.pessoaId, nome: p.nome, total: 0, porFuncao: { COORDENADOR: 0, AUXILIAR: 0, APOIO: 0 }, vezes: [] };
      porPessoa.set(p.pessoaId, l);
    }
    l.total++;
    l.porFuncao[p.funcao]++;
    l.vezes.push({ missaoId: p.missaoId, missaoNome: p.missaoNome, setor: p.setor, funcao: p.funcao });
  }
  return [...porPessoa.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}

export function montarRelatorio(parts: Participacao[], f: Filtros = {}): { missao: LinhaRelatorio[]; setores: LinhaRelatorio[] } {
  const q = semAcento(f.q?.trim() ?? "");
  const filtradas = parts.filter(
    (p) =>
      ehFuncaoCoordenacao(p.funcao) &&
      (!f.tipo || p.missaoTipo === f.tipo) &&
      (!f.funcao || p.funcao === f.funcao) &&
      (!q || q.split(/\s+/).every((t) => semAcento(p.nome).includes(t))),
  );
  const daMissao = filtradas.filter((p) => p.setor === SETOR_COORDENACAO_MISSAO);
  const dosSetores = filtradas.filter((p) => p.setor !== SETOR_COORDENACAO_MISSAO && (!f.setor || p.setor === f.setor));
  return {
    missao: f.setor && f.setor !== SETOR_COORDENACAO_MISSAO ? [] : agrupar(daMissao),
    setores: f.setor === SETOR_COORDENACAO_MISSAO ? [] : agrupar(dosSetores),
  };
}

export const rotuloFuncao = (f: string) => ({ COORDENADOR: "Coordenador", AUXILIAR: "Auxiliar", APOIO: "Apoio" })[f] ?? f;

// "Nunca serviram": quem foi campista (tem ficha de neocampista) e nunca serviu, separado pelo acampamento em que foi
// campista. A pessoa da ficha é achada como nas travas de pós-encontros (mesmo CPF ou, sem CPF dos dois lados, o mesmo
// nome sem acento) e "serviu" é a regra de sempre (ATIVO numa missão encerrada). Módulo puro; a tela busca os dados.
import { chaveNome, digitos, mesmaPessoa } from "./posEncontrosRegras";
import { serviu } from "./serviu";

type MissaoRef = { nome: string; encerradaEm: Date | string | null };
export type PessoaComServos = {
  id: number;
  nome: string;
  cpf: string | null;
  celular: string | null;
  servos: { status: string; missao: MissaoRef }[];
};
export type FichaCampista = { id: number; nome: string; cpf: string | null };

// o que aconteceu com quem nunca serviu: nunca foi chamado, ou foi chamado e não chegou a servir
export type SituacaoNuncaServiu =
  | { tipo: "NUNCA_CHAMADO" }
  | { tipo: "CHAMADO"; recusou: string[]; desistiu: string[]; servindoAgora: string[] };

export type ResultadoFicha<F> = { ficha: F; pessoa: PessoaComServos | null; situacao: SituacaoNuncaServiu };

export function indexarPessoas(pessoas: PessoaComServos[]) {
  const porCpf = new Map<string, PessoaComServos[]>();
  const porNome = new Map<string, PessoaComServos[]>();
  for (const p of pessoas) {
    const c = digitos(p.cpf);
    if (c.length === 11) porCpf.set(c, [...(porCpf.get(c) ?? []), p]);
    const n = chaveNome(p.nome);
    if (n) porNome.set(n, [...(porNome.get(n) ?? []), p]);
  }
  return (ficha: FichaCampista): PessoaComServos[] => {
    const c = digitos(ficha.cpf);
    const candidatas = new Set([...(c.length === 11 ? porCpf.get(c) ?? [] : []), ...(porNome.get(chaveNome(ficha.nome)) ?? [])]);
    return [...candidatas].filter((p) => mesmaPessoa(p, ficha));
  };
}

// fichas cuja pessoa nunca serviu (as que serviram ficam de fora), com a situação de cada uma
export function nuncaServiram<F extends FichaCampista>(fichas: F[], pessoas: PessoaComServos[]): ResultadoFicha<F>[] {
  const achar = indexarPessoas(pessoas);
  const resultado: ResultadoFicha<F>[] = [];
  for (const ficha of fichas) {
    const encontradas = achar(ficha);
    const servos = encontradas.flatMap((p) => p.servos);
    if (servos.some(serviu)) continue;
    const nomes = (filtro: (s: (typeof servos)[number]) => boolean) => [...new Set(servos.filter(filtro).map((s) => s.missao.nome))];
    const recusou = nomes((s) => s.status === "RECUSOU");
    const desistiu = nomes((s) => s.status === "DESISTIU");
    const servindoAgora = nomes((s) => s.status === "ATIVO" && s.missao.encerradaEm == null);
    resultado.push({
      ficha,
      pessoa: encontradas[0] ?? null,
      situacao: recusou.length || desistiu.length || servindoAgora.length ? { tipo: "CHAMADO", recusou, desistiu, servindoAgora } : { tipo: "NUNCA_CHAMADO" },
    });
  }
  return resultado;
}

// Trava dos pós-encontros: quem fez o acampamento (neocampista) só pode servir depois que a missão dele for
// encerrada no Início ("Encerrar missão" = os 5 pós-encontros concluídos). Regras puras; banco em posEncontros.ts.

export const chaveNome = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const digitos = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

// mesma pessoa: mesmo CPF (11 dígitos) ou, sem CPF dos dois lados para comparar, o mesmo nome (sem acento e caixa)
export function mesmaPessoa(a: { nome: string; cpf: string | null }, b: { nome: string; cpf: string | null }): boolean {
  const ca = digitos(a.cpf), cb = digitos(b.cpf);
  if (ca.length === 11 && cb.length === 11) return ca === cb;
  return chaveNome(a.nome) !== "" && chaveNome(a.nome) === chaveNome(b.nome);
}

export const mensagemPosEncontros = (missaoNome: string) =>
  `Não é permitido: fez o ${missaoNome} e ainda não concluiu os 5 pós-encontros. Só pode servir depois que a coordenação encerrar essa missão (Início › Encerrar missão).`;

export const mensagemPosEncontrosPublica = (missaoNome: string) =>
  `Você fez o ${missaoNome} e ainda não concluiu os 5 pós-encontros. A inscrição para servir só é liberada depois que a coordenação encerrar essa missão.`;

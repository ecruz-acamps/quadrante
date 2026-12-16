// Ficha online de exemplo para os testes (como chega do app dos núcleos, já normalizada)
import type { DadosFichaOnline } from "./fichaOnlineRegras";

export function fichaExemplo(extra: Partial<DadosFichaOnline> = {}): DadosFichaOnline {
  return {
    nome: "Maria da Silva Souza", redeSocial: null, cep: "88130625", endereco: "Rua das Flores", numeroEndereco: "12",
    bairro: "Centro", cidade: "Palhoça", telefoneFixo: null, celular: "48999991111", email: null, nascimento: "1980-05-20",
    altura: 1.65, peso: 70, sexo: "FEMININO", batizado: true, primeiraComunhao: false, crismado: false, casouNaIgreja: false,
    segundaUniao: false, pastoral: null, tomaRemedio: false, medicacao: null, alergiaMedicacao: null, restricaoMedica: null,
    vicio: null, parenteAmigo: null, quemConvidou: null, motivo: "Quero conhecer a Deus", camiseta: "M", rg: null,
    cpf: "52998224725",
    responsaveis: [{ nome: "João Souza", parentesco: "Esposo", endereco: "", bairro: "", referencia: "", telefone: "48988882222" }],
    aceiteSaude: true, aceiteLgpd: true, aceiteImagem: true, assinatura: "Maria da Silva Souza", termosVersao: 2,
    ...extra,
  };
}

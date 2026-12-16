// Confirmar a ficha online: ela vira (ou atualiza) o neocampista de mesmo número em Fichas. Regra única usada pela tela
// Fichas online (actionsFichaOnline.ts) e pela API do app dos núcleos, que manda a ficha já aprovada pelo núcleo
// (nucleosApi.ts). O erro volta sem o "confira", que cada tela completa. Fora dos arquivos "use server": quem chama confere antes a permissão.
import { db } from "./db";
import { cpfEmOutraFicha } from "./fichaOnline";
import { dadosParaNeocampista, numeroFicha, type DadosFichaOnline } from "./fichaOnlineRegras";

export type Confirmacao = { ok: true; neocampistaId: number } | { ok: false; erro: string };

export async function gravarNeocampistaDaFicha(
  ficha: { missaoId: number; numero: number; neocampistaId: number | null },
  d: DadosFichaOnline,
  nucleo: string,
): Promise<Confirmacao> {
  const outra = await cpfEmOutraFicha(db, ficha.missaoId, ficha.numero, d.cpf);
  if (outra !== null) return { ok: false, erro: `Este CPF já está na ficha nº ${numeroFicha(outra)}.` };
  const existente = await db.neocampista.findUnique({ where: { missaoId_numero: { missaoId: ficha.missaoId, numero: ficha.numero } } });
  // já existe ficha (de papel) com esse número: só atualiza se for a mesma pessoa (mesmo CPF); nunca sobrescreve outra
  if (existente && existente.id !== ficha.neocampistaId && (existente.cpf ?? "").replace(/\D/g, "") !== d.cpf) {
    return {
      ok: false,
      erro: `Já existe a ficha nº ${numeroFicha(ficha.numero)} de ${existente.nome} em Fichas (papel), com outro CPF.`,
    };
  }
  const campos = { ...dadosParaNeocampista(d), nucleo, observacao: existente?.observacao ?? "Ficha online" };
  const neo = existente
    ? await db.neocampista.update({ where: { id: existente.id }, data: campos })
    : await db.neocampista.create({ data: { missaoId: ficha.missaoId, numero: ficha.numero, situacao: "PENDENTE", ...campos } });
  return { ok: true, neocampistaId: neo.id };
}

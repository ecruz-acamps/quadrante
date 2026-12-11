// Fotos dos servos vindas do sistema de pré-fichas (foto da conta do participante), para reconhecer quem é quem.
//  - Consulta lá quais pessoas daqui têm foto (pelo CPF; sem CPF, pelo nome + telefone quando só uma conta casa).
//  - Baixa só as novas ou trocadas (a "versao" muda quando a pessoa troca a foto) e apaga as que sumiram de lá.
//  - Roda pelo botão em Configurações › Pré-fichas e sozinha, no máximo a cada 6 horas, quando alguém abre o
//    Quadrante de Servos (em segundo plano: a tela não espera).
// Precisa das pré-fichas 2.44.0 ou mais nova.
import { db } from "./db";
import { chamarPrefichas, prefichasConfigurada } from "./prefichas";

export const INTERVALO_FOTOS_MS = 6 * 60 * 60 * 1000;
const LOTE = 2000;
const MAX_BYTES = 300 * 1024;
const BAIXAR_EM_PARALELO = 4;

type FotoRemota = { ref: number; id: number; versao: number; por: "cpf" | "nome_telefone" };
export type ResultadoFotos = { ok: true; fotos: number; baixadas: number; removidas: number } | { ok: false; erro: string };

// JPEG de verdade (começa com FF D8 FF) e dentro do limite
export function jpegAceito(buf: Uint8Array): boolean {
  return buf.length >= 100 && buf.length <= MAX_BYTES && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

// o que precisa ser baixado, mantido ou apagado (puro, para teste)
export function planejarFotos(
  remotas: FotoRemota[],
  locais: { pessoaId: number; versao: string; participanteId: number }[],
): { baixar: FotoRemota[]; atualizarPor: FotoRemota[]; apagar: number[] } {
  const porPessoa = new Map(locais.map((l) => [l.pessoaId, l]));
  const comFoto = new Set(remotas.map((r) => r.ref));
  const baixar: FotoRemota[] = [];
  const atualizarPor: FotoRemota[] = [];
  for (const r of remotas) {
    const l = porPessoa.get(r.ref);
    if (!l || l.versao !== String(r.versao) || l.participanteId !== r.id) baixar.push(r);
    else atualizarPor.push(r);
  }
  return { baixar, atualizarPor, apagar: locais.filter((l) => !comFoto.has(l.pessoaId)).map((l) => l.pessoaId) };
}

async function baixarFoto(id: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const url = process.env.PREFICHAS_URL;
  const chave = process.env.PREFICHAS_CHAVE;
  if (!url || !chave) return null;
  try {
    const r = await fetch(`${url}/api/integracao/v1/fotos/${id}`, {
      headers: { authorization: `Bearer ${chave}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/jpeg")) return null;
    const buf = new Uint8Array(await r.arrayBuffer()) as Uint8Array<ArrayBuffer>;
    return jpegAceito(buf) ? buf : null;
  } catch {
    return null;
  }
}

let rodando: Promise<ResultadoFotos> | null = null;

// uma sincronização por vez: quem chama durante outra recebe o resultado dela
export function sincronizarFotos(): Promise<ResultadoFotos> {
  rodando ??= executar().finally(() => {
    rodando = null;
  });
  return rodando;
}

async function executar(): Promise<ResultadoFotos> {
  if (!prefichasConfigurada()) return { ok: false, erro: "Integração com as pré-fichas não configurada (Configurações › Pré-fichas)." };
  // só quem já serviu ou está no quadrante de alguma missão
  const pessoas = await db.pessoa.findMany({
    where: { servos: { some: {} } },
    select: { id: true, cpf: true, nome: true, celular: true },
  });
  const remotas: FotoRemota[] = [];
  for (let i = 0; i < pessoas.length; i += LOTE) {
    const lote = pessoas.slice(i, i + LOTE).map((p) => ({ ref: p.id, cpf: p.cpf ?? undefined, nome: p.nome, telefone: p.celular ?? undefined }));
    const r = await chamarPrefichas<{ fotos: FotoRemota[] }>("POST", "/fotos/consultar", { pessoas: lote }, { timeoutMs: 30_000 });
    if (!r.ok) {
      const erro = r.erro.includes("não tem a integração") ? "As pré-fichas ainda não entregam fotos (atualize-as para a versão 2.44.0 ou mais nova)." : r.erro;
      await registrar({ erro });
      return { ok: false, erro };
    }
    remotas.push(...(r.dados?.fotos ?? []).filter((f) => Number.isInteger(f.ref) && Number.isInteger(f.id)));
  }

  const locais = await db.pessoaFoto.findMany({ select: { pessoaId: true, versao: true, participanteId: true } });
  const plano = planejarFotos(remotas, locais);

  let baixadas = 0;
  const fila = [...plano.baixar];
  await Promise.all(
    Array.from({ length: BAIXAR_EM_PARALELO }, async () => {
      for (let f = fila.shift(); f; f = fila.shift()) {
        const dados = await baixarFoto(f.id);
        if (!dados) continue;
        const campos = { dados, versao: String(f.versao), participanteId: f.id, por: f.por };
        await db.pessoaFoto.upsert({ where: { pessoaId: f.ref }, create: { pessoaId: f.ref, ...campos }, update: campos });
        baixadas++;
      }
    }),
  );
  const removidas = plano.apagar.length ? (await db.pessoaFoto.deleteMany({ where: { pessoaId: { in: plano.apagar } } })).count : 0;
  const fotos = await db.pessoaFoto.count();
  await registrar({ fotos, baixadas, removidas });
  return { ok: true, fotos, baixadas, removidas };
}

async function registrar(d: { fotos?: number; baixadas?: number; removidas?: number; erro?: string }) {
  const dados = { em: new Date(), fotos: d.fotos ?? 0, baixadas: d.baixadas ?? 0, removidas: d.removidas ?? 0, erro: d.erro ?? null };
  if (d.erro) {
    // falhou: mantém os números da última vez que deu certo
    await db.sincronizacaoFotos.upsert({ where: { id: 1 }, create: { id: 1, ...dados }, update: { em: dados.em, erro: dados.erro } });
  } else {
    await db.sincronizacaoFotos.upsert({ where: { id: 1 }, create: { id: 1, ...dados }, update: dados });
  }
}

// chamada ao abrir o Quadrante de Servos: sincroniza em segundo plano se a última foi há mais de 6 horas
export async function sincronizarFotosSeVencida(): Promise<void> {
  if (!prefichasConfigurada() || rodando) return;
  const ultima = await db.sincronizacaoFotos.findUnique({ where: { id: 1 }, select: { em: true } });
  if (ultima && Date.now() - ultima.em.getTime() < INTERVALO_FOTOS_MS) return;
  await sincronizarFotos().catch((e) => console.error("Fotos das pré-fichas:", e));
}

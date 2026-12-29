// Assistente (IA): conversa com o Gemini (API REST da Google). O Gemini recebe a pergunta, a estrutura das tabelas e
// uma ferramenta "consultar_banco"; ele escreve consultas SQL de leitura, o Quadrante roda (assistenteBanco.ts) e
// devolve o resultado. Com `enviarDados` desligado, o Gemini recebe só as colunas e a quantidade de linhas: os dados
// ficam no servidor e aparecem só na tela. Ligado (projeto do Google Cloud com faturamento), recebe as linhas para
// escrever a resposta. `fetch` e `executar` vêm de fora para os testes.
import { resultadoParaIA, validarConsulta, type ResultadoConsulta } from "./assistenteSql";

export const MODELO_PADRAO = "gemini-2.5-flash";
// GEMINI_API_URL só para testes locais (um Gemini de mentira); em produção fica o endereço da Google
const API = process.env.GEMINI_API_URL || "https://generativelanguage.googleapis.com/v1beta";
const MAX_CONSULTAS = 8;

export type Consulta = { sql: string; objetivo: string; resultado?: ResultadoConsulta; erro?: string };
export type Troca = { pergunta: string; resposta: string };
export type RespostaAssistente = { resposta: string; consultas: Consulta[] } | { erro: string; consultas: Consulta[] };

type Parte = { text?: string; thought?: boolean; functionCall?: { name: string; args?: Record<string, unknown> }; functionResponse?: unknown; [k: string]: unknown };
type Conteudo = { role: "user" | "model"; parts: Parte[] };

export function instrucoes(esquema: string, enviarDados: boolean, hoje: string): string {
  return `Você é o assistente de dados do Quadrante, o sistema de um movimento católico de acampamentos (Movimento Campista).
Responda em português do Brasil, de forma curta e direta, a perguntas sobre o banco de dados.

Como trabalhar:
- Use a ferramenta consultar_banco para buscar os dados. Nunca invente números ou nomes: tudo vem de consultas.
- O banco é SQLite. Escreva só SELECT (ou WITH ... SELECT). Você não pode alterar nada; se pedirem alteração, diga que o assistente só consulta.
- Use os nomes de tabelas e colunas exatamente como no esquema (o nome da tabela é o nome do model).
- Datas DateTime ficam em milissegundos desde 1970: use datetime(coluna/1000, 'unixepoch', '-3 hours') para ler. Campos String de data (ex.: dataInicio, ate) já são texto 'AAAA-MM-DD'.
- Nomes podem ter acento e caixa diferentes: compare com LIKE ou lower(); para achar uma pessoa use também o CPF quando houver.
- Hoje é ${hoje}.
- Prefira consultas que já agreguem (COUNT, GROUP BY) a trazer muitas linhas.
- Na resposta final, não monte tabelas em markdown (o sistema já mostra o resultado de cada consulta em tabela); use frases e, se precisar, uma lista curta.
${enviarDados ? "- Você recebe as linhas de cada consulta; use-as para responder." : "- Por privacidade você NÃO recebe as linhas das consultas, só as colunas e a quantidade. O usuário vê as tabelas na tela. Na resposta, explique o que cada consulta mostra (ex.: \"a tabela abaixo lista...\") e use a quantidade de linhas quando ela responder à pergunta; não invente valores."}

Termos do movimento:
- Missao: um acampamento (tipo MIRIM, FAC, JUVENIL, SENIOR ou CASAIS; "nome" começa pela edição, ex.: "25º Acampamento Sênior"). A missão ativa é a que está aberta (encerradaEm nulo).
- Neocampista: ficha de quem vai fazer (ou fez) o acampamento como campista, numa missão; tem tribo (Tribo) e núcleo.
- Pessoa: cadastro de quem serve; Servo: a participação de uma pessoa como servo numa missão (setor, funcao, status ATIVO/RECUSOU/DESISTIU).
- "Serviu" = Servo com status ATIVO numa Missao com encerradaEm preenchido. RECUSOU/DESISTIU não contam.
- Para ligar Neocampista e Pessoa (quem foi campista e depois serviu) compare o CPF (só dígitos) ou, sem CPF, o nome.
- Tribo/TriboLider: as tribos dos neocampistas e seus líderes (servos). Candidato: inscrição para servir.
- AvaliacaoLider: Cade dos líderes, a avaliação de cada neocampista pelos líderes da tribo (pós-encontros de 0 a 5, comunidade SIM/NAO/NAO_SEI, setores em JSON).

Esquema (Prisma; os comentários explicam os campos):
${esquema}`;
}

const FERRAMENTA = {
  functionDeclarations: [
    {
      name: "consultar_banco",
      description: "Roda uma consulta SQL de leitura (SELECT/WITH) no banco SQLite do Quadrante e devolve o resultado (até 500 linhas).",
      parameters: {
        type: "object",
        properties: {
          sql: { type: "string", description: "Uma única consulta SELECT ou WITH, sem ';' no meio." },
          objetivo: { type: "string", description: "Em poucas palavras, o que a consulta busca (mostrado ao usuário)." },
        },
        required: ["sql", "objetivo"],
      },
    },
  ],
};

// erro da API do Gemini em português
export function mensagemErroGemini(status: number, corpo: string): string {
  let msg = "";
  try {
    msg = (JSON.parse(corpo) as { error?: { message?: string } }).error?.message ?? "";
  } catch {
    msg = corpo.slice(0, 200);
  }
  if (status === 400 && /api key/i.test(msg)) return "A chave do Gemini não é válida. Confira em Configurações › Assistente (IA).";
  if (status === 403) return "A chave do Gemini não tem permissão para este modelo (ou a API não está ativada no projeto).";
  if (status === 404) return "Modelo do Gemini não encontrado. Troque o modelo em Configurações › Assistente (IA).";
  if (status === 429) return "O limite de uso do Gemini foi atingido. Espere um minuto e tente de novo (o plano gratuito permite poucas perguntas por minuto e por dia).";
  if (status >= 500) return "O Gemini está fora do ar ou sobrecarregado. Tente de novo em instantes.";
  return `O Gemini recusou o pedido (${status})${msg ? `: ${msg}` : ""}.`;
}

export async function chamarGemini(o: { chave: string; modelo: string; sistema: string; conteudos: Conteudo[]; f?: typeof fetch; comFerramenta?: boolean }) {
  const res = await (o.f ?? fetch)(`${API}/models/${encodeURIComponent(o.modelo)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": o.chave },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: o.sistema }] },
      contents: o.conteudos,
      tools: [FERRAMENTA],
      // última rodada: proíbe novas consultas para forçar a resposta (a ferramenta continua declarada por causa do histórico)
      ...(o.comFerramenta === false ? { toolConfig: { functionCallingConfig: { mode: "NONE" } } } : {}),
      generationConfig: { temperature: 0.2 },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const corpo = await res.text();
  if (!res.ok) throw new Error(mensagemErroGemini(res.status, corpo));
  const dados = JSON.parse(corpo) as { candidates?: { content?: Conteudo; finishReason?: string }[]; promptFeedback?: { blockReason?: string } };
  const c = dados.candidates?.[0];
  if (!c?.content) {
    if (dados.promptFeedback?.blockReason) throw new Error("O Gemini se recusou a responder esta pergunta (filtro de segurança).");
    throw new Error("O Gemini não devolveu resposta.");
  }
  return { ...c.content, role: "model" as const, parts: c.content.parts ?? [] };
}

export async function perguntar(o: {
  pergunta: string;
  historico: Troca[];
  chave: string;
  modelo: string;
  enviarDados: boolean;
  esquema: string;
  hoje: string;
  executar: (sql: string) => Promise<ResultadoConsulta>;
  f?: typeof fetch;
}): Promise<RespostaAssistente> {
  const sistema = instrucoes(o.esquema, o.enviarDados, o.hoje);
  // as últimas trocas viram contexto (só o texto; sem os dados das tabelas)
  const conteudos: Conteudo[] = o.historico.slice(-5).flatMap((t) => [
    { role: "user" as const, parts: [{ text: t.pergunta }] },
    { role: "model" as const, parts: [{ text: t.resposta }] },
  ]);
  conteudos.push({ role: "user", parts: [{ text: o.pergunta }] });
  const consultas: Consulta[] = [];

  try {
    for (let rodada = 0; rodada <= MAX_CONSULTAS; rodada++) {
      const ultima = rodada === MAX_CONSULTAS;
      const resposta = await chamarGemini({ chave: o.chave, modelo: o.modelo, sistema, conteudos, f: o.f, comFerramenta: !ultima });
      conteudos.push(resposta); // devolve as partes como vieram (o Gemini exige as "assinaturas de pensamento")
      const chamadas = resposta.parts.filter((p) => p.functionCall);
      if (!chamadas.length) {
        const texto = resposta.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("").trim();
        return { resposta: texto || "O Gemini não escreveu uma resposta.", consultas };
      }
      const devolver: Parte[] = [];
      for (const ch of chamadas) {
        const args = ch.functionCall!.args ?? {};
        const consulta: Consulta = { sql: String(args.sql ?? ""), objetivo: String(args.objetivo ?? "") };
        consultas.push(consulta);
        let retorno: Record<string, unknown>;
        const v = validarConsulta(consulta.sql);
        if ("erro" in v) {
          consulta.erro = v.erro;
          retorno = { erro: v.erro };
        } else {
          try {
            consulta.resultado = await o.executar(v.sql);
            const r = consulta.resultado;
            retorno = o.enviarDados
              ? resultadoParaIA(r)
              : { colunas: r.colunas, total_de_linhas: r.total, mais_linhas_que_o_limite: r.truncado, observacao: "Linhas não enviadas (privacidade); o usuário vê a tabela." };
          } catch (e) {
            consulta.erro = (e as Error).message;
            retorno = { erro: consulta.erro };
          }
        }
        devolver.push({ functionResponse: { name: ch.functionCall!.name, response: retorno } });
      }
      conteudos.push({ role: "user", parts: devolver });
    }
    return { erro: "O Gemini fez consultas demais sem chegar a uma resposta. Tente perguntar de outro jeito.", consultas };
  } catch (e) {
    return { erro: (e as Error).message, consultas };
  }
}

// PDF da ficha online preenchida (A4, com a selfie): vai para o OneDrive como a ficha preenchida das fichas de papel
// ("NNN - Nome.pdf" na pasta da missão › Fichas, com cópia na pasta da tribo) e pode ser baixado na conferência.
import { PDFDocument, PageSizes, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { idadeEm, numeroFicha, type DadosFichaOnline } from "./fichaOnlineRegras";
import { telefone } from "./format";

export type FichaOnlinePdf = {
  numero: number;
  missaoNome: string;
  nucleo: string | null;
  dados: DadosFichaOnline;
  selfie: Uint8Array | null; // JPEG
  enviadaEm: Date | null;
  aceiteEm: Date | null;
  ipEnvio: string | null;
  confirmadaEm: Date | null;
  confirmadaPor: string | null;
};

// textos dos termos aceitos no formulário (src/app/ficha/[slug]/FichaOnlineForm.tsx), na versão atual (TERMOS_VERSAO).
// O PDF mostra o texto que a pessoa aceitou: ficha da versão 1 sai com o termo de LGPD antigo.
const LGPD_V1 =
  "Manifesto livre, informada e inequívoca concordância com o tratamento dos meus dados pessoais preenchidos nesta ficha de inscrição para a finalidade específica a que ela se destina, em conformidade com a Lei nº 13.709/2018.";
const LGPD_V2_ACRESCIMO =
  " Estou ciente de que, além da secretaria do acampamento, o núcleo que me entregou esta ficha tem acesso aos dados preenchidos e à selfie, para acompanhar a minha inscrição.";
export function termosDaVersao(versao: number | undefined) {
  if ((versao ?? 1) >= 2) return TERMOS;
  return TERMOS.map(([titulo, texto]) => [titulo, texto === LGPD_V1 + LGPD_V2_ACRESCIMO ? LGPD_V1 : texto] as const);
}
const TERMOS = [
  [
    "Declaração de saúde",
    "Declaro estar em boas condições físicas para participar deste acampamento, e isento a Arquidiocese de Florianópolis (CNPJ 83.932.343/0001-11), a Associação dos Campistas São Padre Pio (CNPJ 27.883.687/0001-07), o Diretor Espiritual, a Coordenação Geral e demais coordenadores desta missão de toda e qualquer responsabilidade sobre minha saúde em geral.",
  ],
  [
    "Lei Geral de Proteção de Dados (LGPD)",
    LGPD_V1 + LGPD_V2_ACRESCIMO,
  ],
  [
    "Uso de imagem",
    "Durante o acampamento e na missa de encerramento, a equipe organizadora e a Comunicação do acampamento poderão realizar registros fotográficos e audiovisuais com finalidade pastoral, evangelizadora, informativa e institucional. Autorizo o uso da minha imagem e voz nas redes sociais oficiais do Acampamento São Padre Pio, das paróquias locais e de grupos ligados ao acampamento; em materiais impressos ou digitais de conteúdo pastoral e de divulgação de futuros acampamentos; e em apresentações internas e públicas do acampamento. Esta autorização é concedida sem que dela decorra qualquer obrigação de pagamento, indenização ou ressarcimento.",
  ],
] as const;

const dataHora = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");
const simNao = (b: boolean) => (b ? "Sim" : "Não");
const vazio = (v: string | null | undefined) => (v && v.trim() ? v : "—");

// as fontes padrão do PDF só têm o alfabeto latino (WinAnsi): acentos e ç passam; emoji e afins viram "?"
export function textoPdf(s: string): string {
  return s
    .normalize("NFC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\r\t]/g, " ")
    .replace(/[^\n\x20-\x7E -ÿ]/gu, "?");
}

// quebra o texto em linhas que cabem na largura
export function quebrarLinhas(texto: string, largura: number, medir: (s: string) => number): string[] {
  const linhas: string[] = [];
  for (const paragrafo of textoPdf(texto).split("\n")) {
    let atual = "";
    for (const palavra of paragrafo.split(/ +/)) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (medir(tentativa) <= largura || !atual) {
        // palavra sozinha maior que a linha: corta
        if (!atual && medir(palavra) > largura) {
          let pedaco = "";
          for (const ch of palavra) {
            if (medir(pedaco + ch) > largura && pedaco) {
              linhas.push(pedaco);
              pedaco = "";
            }
            pedaco += ch;
          }
          atual = pedaco;
        } else atual = tentativa;
      } else {
        linhas.push(atual);
        atual = palavra;
      }
    }
    linhas.push(atual);
  }
  return linhas;
}

const [LARGURA, ALTURA] = PageSizes.A4;
const MARGEM = 42;
const COR_TEXTO = rgb(0.12, 0.16, 0.24);
const COR_SUAVE = rgb(0.38, 0.42, 0.5);
const COR_LINHA = rgb(0.85, 0.87, 0.9);

export async function gerarPdfFichaOnline(f: FichaOnlinePdf): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(textoPdf(`Ficha ${numeroFicha(f.numero)} - ${f.dados.nome}`));
  doc.setAuthor("Quadrante - Acampamento São Padre Pio");
  doc.setCreator("Quadrante");
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);

  let pagina: PDFPage = doc.addPage(PageSizes.A4);
  let y = ALTURA - MARGEM;
  const novaPagina = () => {
    pagina = doc.addPage(PageSizes.A4);
    y = ALTURA - MARGEM;
  };
  const garantir = (altura: number) => {
    if (y - altura < MARGEM + 20) novaPagina();
  };
  const escrever = (texto: string, x: number, tamanho: number, font: PDFFont = fonte, cor = COR_TEXTO) =>
    pagina.drawText(textoPdf(texto), { x, y, size: tamanho, font, color: cor });

  // cabeçalho
  const d = f.dados;
  const larguraSelfie = 96;
  escrever("Acampamento São Padre Pio", MARGEM, 10, negrito, COR_SUAVE);
  y -= 22;
  escrever(`Ficha de inscrição nº ${numeroFicha(f.numero)}`, MARGEM, 18, negrito);
  y -= 18;
  escrever(f.missaoNome, MARGEM, 11);
  y -= 15;
  escrever(`Núcleo: ${vazio(f.nucleo)}`, MARGEM, 10, fonte, COR_SUAVE);
  y -= 13;
  escrever(`Ficha online enviada em ${dataHora(f.enviadaEm)}`, MARGEM, 9, fonte, COR_SUAVE);
  if (f.confirmadaEm) {
    y -= 12;
    escrever(`Conferida em ${dataHora(f.confirmadaEm)}${f.confirmadaPor ? ` por ${f.confirmadaPor}` : ""}`, MARGEM, 9, fonte, COR_SUAVE);
  }
  if (f.selfie) {
    try {
      const img = await doc.embedJpg(new Uint8Array(f.selfie));
      const escala = larguraSelfie / img.width;
      const h = Math.min(img.height * escala, 128);
      const w = img.width * (h / img.height);
      pagina.drawImage(img, { x: LARGURA - MARGEM - w, y: ALTURA - MARGEM - h + 6, width: w, height: h });
    } catch {
      // selfie ilegível: o PDF sai sem ela
    }
  }
  y = Math.min(y, ALTURA - MARGEM - 128) - 18;

  const colRotulo = 150;
  const larguraValor = LARGURA - 2 * MARGEM - colRotulo;
  const secao = (titulo: string) => {
    garantir(40);
    y -= 8;
    escrever(titulo, MARGEM, 12, negrito);
    y -= 6;
    pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 0.8, color: COR_TEXTO });
    y -= 14;
  };
  const linha = (rotulo: string, valor: string | null | undefined) => {
    const rot = quebrarLinhas(rotulo, colRotulo - 10, (s) => fonte.widthOfTextAtSize(s, 9));
    const val = quebrarLinhas(vazio(valor), larguraValor, (s) => fonte.widthOfTextAtSize(s, 10));
    const n = Math.max(rot.length, val.length);
    garantir(n * 12 + 6);
    const topo = y;
    rot.forEach((l, i) => pagina.drawText(l, { x: MARGEM, y: topo - i * 12, size: 9, font: fonte, color: COR_SUAVE }));
    val.forEach((l, i) => pagina.drawText(l, { x: MARGEM + colRotulo, y: topo - i * 12, size: 10, font: fonte, color: COR_TEXTO }));
    y = topo - n * 12 - 3;
    pagina.drawLine({ start: { x: MARGEM, y: y + 7 }, end: { x: LARGURA - MARGEM, y: y + 7 }, thickness: 0.4, color: COR_LINHA });
    y -= 4;
  };
  const paragrafo = (texto: string, tamanho = 8.5) => {
    for (const l of quebrarLinhas(texto, LARGURA - 2 * MARGEM, (s) => fonte.widthOfTextAtSize(s, tamanho))) {
      garantir(tamanho + 3);
      pagina.drawText(l, { x: MARGEM, y, size: tamanho, font: fonte, color: COR_TEXTO });
      y -= tamanho + 3;
    }
  };

  const idade = idadeEm(d.nascimento, new Date());
  secao("Dados pessoais");
  linha("Nome", d.nome);
  linha("Rede social", d.redeSocial ?? "Não");
  linha("Endereço", `${d.endereco}, ${d.numeroEndereco} - ${d.bairro}, ${d.cidade}${d.cep ? ` - CEP ${d.cep.replace(/(\d{5})(\d{3})/, "$1-$2")}` : ""}`);
  linha("Celular", telefone(d.celular));
  linha("Telefone fixo", d.telefoneFixo ? telefone(d.telefoneFixo) : null);
  linha("E-mail", d.email);
  linha("Nascimento", `${d.nascimento.split("-").reverse().join("/")}${idade !== null ? ` (${idade} anos)` : ""}`);
  linha("Altura / peso", `${d.altura ? `${String(d.altura).replace(".", ",")} m` : "-"} / ${d.peso ? `${d.peso} kg` : "-"}`);
  linha("Sexo", d.sexo === "FEMININO" ? "Feminino" : "Masculino");
  linha("CPF / RG", `${d.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")} / ${d.rg ?? "-"}`);

  secao("Vida na Igreja");
  linha("Batizado", simNao(d.batizado));
  linha("1ª comunhão", simNao(d.primeiraComunhao));
  linha("Crismado", simNao(d.crismado));
  linha("Casou na Igreja", simNao(d.casouNaIgreja));
  linha("Segunda união", simNao(d.segundaUniao));
  linha("Movimento / pastoral", d.pastoral);

  secao("Saúde");
  linha("Toma remédio", simNao(d.tomaRemedio));
  if (d.medicacao) {
    linha("Jejum", d.medicacao.jejum);
    linha("Manhã", d.medicacao.manha);
    linha("Meio-dia", d.medicacao.meioDia);
    linha("Noite", d.medicacao.noite);
  }
  linha("Alergia a medicação", d.alergiaMedicacao ?? "Não");
  linha("Restrição médica", d.restricaoMedica);
  linha("Vício", d.vicio);

  secao("Sobre o acampamento");
  linha("Parente ou amigo", d.parenteAmigo);
  linha("Quem convidou", d.quemConvidou);
  linha("Por que quer participar", d.motivo);
  linha("Camiseta", d.camiseta);

  secao("Responsáveis");
  for (const r of d.responsaveis) {
    linha(
      `${r.nome} (${r.parentesco})`,
      [telefone(r.telefone), [r.endereco, r.bairro].filter(Boolean).join(" - "), r.referencia && `Ref.: ${r.referencia}`].filter(Boolean).join("\n"),
    );
  }

  secao("Termos (aceite digital)");
  for (const [titulo, texto] of termosDaVersao(d.termosVersao)) {
    garantir(30);
    pagina.drawText(textoPdf(`${titulo}: aceito`), { x: MARGEM, y, size: 9, font: negrito, color: COR_TEXTO });
    y -= 12;
    paragrafo(texto);
    y -= 4;
  }
  linha("Assinatura (nome digitado)", d.assinatura);
  linha("Data e hora do aceite", dataHora(f.aceiteEm));
  linha("Endereço IP", f.ipEnvio);

  // rodapé em todas as páginas
  const paginas = doc.getPages();
  paginas.forEach((p, i) =>
    p.drawText(textoPdf(`Ficha nº ${numeroFicha(f.numero)} - ${d.nome} · gerada pelo Quadrante · página ${i + 1} de ${paginas.length}`), {
      x: MARGEM,
      y: MARGEM - 18,
      size: 7.5,
      font: fonte,
      color: COR_SUAVE,
    }),
  );
  return doc.save();
}

// Selfie da ficha online (obrigatória). O navegador do neocampista já reduz e converte para JPEG, mas o servidor
// NÃO confia nisso: confere a estrutura do arquivo e remove os metadados (EXIF, GPS, miniaturas, comentários).
// No Quadrante, só SUPER, ADMIN e a secretaria (quem confere a ficha) veem a selfie (nunca o coordenador) — por isso ela não vira a
// foto do servo. Fora dele, o núcleo dono da ficha também vê, pelo app dos núcleos (lib/nucleosApi.ts).
export const SELFIE_MAX_BYTES = 300 * 1024;
export const SELFIE_LADO = 800; // maior lado, em px, que o navegador gera
const LADO_MIN = 32;
const LADO_MAX = 2000;
const SOF_ACEITOS = new Set([0xc0, 0xc1, 0xc2]); // JPEG comum (baseline/progressivo)
const SOF_RECUSADOS = new Set([0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]); // sem perdas / aritmético

const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];

/**
 * Valida um JPEG e devolve uma cópia limpa (só os segmentos necessários para a imagem), ou null se for inválido.
 * Recusa: não-JPEG, arquivo truncado, bytes escondidos depois do fim, dimensões fora de 32–2000 px.
 */
export function limparJpeg(buf: Uint8Array, maxBytes = SELFIE_MAX_BYTES): Uint8Array<ArrayBuffer> | null {
  if (buf.length < 100 || buf.length > maxBytes) return null;
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return null;
  const saida: Uint8Array[] = [Uint8Array.of(0xff, 0xd8)];
  let i = 2;
  let dims: { w: number; h: number } | null = null;
  let varreduras = 0;
  for (;;) {
    if (i + 1 >= buf.length || buf[i] !== 0xff) return null;
    const m = buf[i + 1];
    if (m === 0xff) {
      i++; // preenchimento
      continue;
    }
    if (m === 0xd9) {
      saida.push(Uint8Array.of(0xff, 0xd9));
      i += 2;
      break;
    }
    if (m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xd8)) return null; // marcador fora de lugar
    if (i + 4 > buf.length) return null;
    const len = u16(buf, i + 2);
    if (len < 2 || i + 2 + len > buf.length) return null;
    const seg = buf.subarray(i, i + 2 + len);
    i += 2 + len;
    if (SOF_RECUSADOS.has(m)) return null;
    if (SOF_ACEITOS.has(m)) {
      if (len < 8 || dims) return null;
      dims = { h: u16(seg, 5), w: u16(seg, 7) };
    }
    const metadado = (m >= 0xe1 && m <= 0xef) || m === 0xfe; // APP1..APP15 (EXIF, GPS, ICC…) e comentários
    if (!metadado) saida.push(seg);
    if (m === 0xda) {
      // dados da varredura: até o próximo marcador de verdade
      if (!dims) return null;
      varreduras++;
      let j = i;
      while (j + 1 < buf.length && !(buf[j] === 0xff && buf[j + 1] !== 0x00 && !(buf[j + 1] >= 0xd0 && buf[j + 1] <= 0xd7))) j++;
      if (j + 1 >= buf.length) return null;
      saida.push(buf.subarray(i, j));
      i = j;
    }
  }
  if (i !== buf.length) return null; // nada pode vir depois do fim da imagem
  if (!dims || !varreduras) return null;
  if (dims.w < LADO_MIN || dims.h < LADO_MIN || dims.w > LADO_MAX || dims.h > LADO_MAX) return null;
  const total = saida.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let k = 0;
  for (const p of saida) {
    out.set(p, k);
    k += p.length;
  }
  return out;
}

export type SelfieRecebida = { ok: true; jpeg: Uint8Array<ArrayBuffer> } | { ok: false; erro: string } | { ok: null };

// lê o campo "selfie" do formulário: ausente/vazio → { ok: null }
export async function lerSelfie(valor: FormDataEntryValue | null): Promise<SelfieRecebida> {
  if (!valor || typeof valor === "string" || valor.size === 0) return { ok: null };
  if (valor.size > SELFIE_MAX_BYTES) return { ok: false, erro: "A selfie ficou grande demais. Tente outra foto." };
  const jpeg = limparJpeg(new Uint8Array(await valor.arrayBuffer()));
  return jpeg ? { ok: true, jpeg } : { ok: false, erro: "Não foi possível ler a selfie. Tire outra foto e tente de novo." };
}

export const ROLES_SELFIE = ["SUPER", "ADMIN", "SERVO_SECRETARIA"] as const;
export const podeVerSelfie = (role: string) => (ROLES_SELFIE as readonly string[]).includes(role);
// quem confere a ficha online (confirma ou devolve) é quem vê a selfie
export const podeConferirFichaOnline = podeVerSelfie;

import { test } from "node:test";
import assert from "node:assert/strict";
import { lerSelfie, limparJpeg, podeVerSelfie, SELFIE_MAX_BYTES } from "./selfie";

const seg = (m: number, corpo: number[]) => [0xff, m, ((corpo.length + 2) >> 8) & 0xff, (corpo.length + 2) & 0xff, ...corpo];
const sof = (w: number, h: number) => seg(0xc0, [8, h >> 8, h & 0xff, w >> 8, w & 0xff, 1, 1, 0x11, 0]);
const exif = seg(0xe1, [...Buffer.from("Exif\0\0GPS-SECRETO"), ...Array(40).fill(7)]);
const comentario = seg(0xfe, [...Buffer.from("comentario escondido")]);
const jfif = seg(0xe0, [...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const varredura = [...seg(0xda, [1, 1, 0, 0, 0x3f, 0]), ...Array(60).fill(0x12), 0xff, 0x00, 0x34];
const jpeg = (partes: number[][], fim = [0xff, 0xd9]) => Uint8Array.from([0xff, 0xd8, ...partes.flat(), ...fim]);

test("limparJpeg tira EXIF e comentários e mantém a imagem", () => {
  const limpo = limparJpeg(jpeg([jfif, exif, comentario, sof(640, 800), varredura]));
  assert.ok(limpo);
  const txt = Buffer.from(limpo).toString("latin1");
  assert.ok(!txt.includes("GPS-SECRETO") && !txt.includes("comentario"));
  assert.ok(txt.includes("JFIF"));
  assert.deepEqual([...limpo.subarray(-2)], [0xff, 0xd9]);
  assert.deepEqual(Buffer.from(limpo), Buffer.from(jpeg([jfif, sof(640, 800), varredura])));
});

test("limparJpeg recusa o que não é JPEG, truncado, com sobra ou fora do tamanho", () => {
  assert.equal(limparJpeg(Uint8Array.from(Buffer.from("<svg onload=alert(1)>".padEnd(200, " ")))), null);
  assert.equal(limparJpeg(jpeg([jfif, sof(640, 800), varredura], [])), null); // sem fim
  assert.equal(limparJpeg(Uint8Array.from([...jpeg([jfif, exif, sof(640, 800), varredura]), 0x3c, 0x73])), null); // bytes depois do fim
  assert.equal(limparJpeg(jpeg([jfif, exif, sof(10, 10), varredura])), null); // pequena demais
  assert.equal(limparJpeg(jpeg([jfif, exif, sof(5000, 800), varredura])), null); // grande demais
  assert.equal(limparJpeg(jpeg([jfif, exif, varredura])), null); // sem SOF
  assert.equal(limparJpeg(new Uint8Array(SELFIE_MAX_BYTES + 1).fill(0xff)), null);
});

test("lerSelfie: vazio, inválido e válido", async () => {
  assert.deepEqual(await lerSelfie(null), { ok: null });
  assert.deepEqual(await lerSelfie(""), { ok: null });
  assert.deepEqual(await lerSelfie(new File([], "selfie.jpg")), { ok: null });
  const ruim = await lerSelfie(new File(["não é imagem".padEnd(300, "x")], "selfie.jpg"));
  assert.equal(ruim.ok, false);
  const boa = await lerSelfie(new File([jpeg([jfif, exif, sof(640, 800), varredura])], "selfie.jpg"));
  assert.equal(boa.ok, true);
});

test("só SUPER, ADMIN e secretaria veem a selfie", () => {
  assert.ok(podeVerSelfie("SUPER") && podeVerSelfie("ADMIN") && podeVerSelfie("SERVO_SECRETARIA"));
  assert.ok(!podeVerSelfie("COORDENADOR"));
});

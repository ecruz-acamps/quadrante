import { test } from "node:test";
import assert from "node:assert/strict";
import { ipValido, validarConfigHa, type EntradaHa } from "./haConfig";

const CHAVE = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJw8Zf0w3u9hJ2Lr1mX4qVb7cT5kP8sN6yD3eR1aQ2zG quadrante-ha@srv1";
const ok: EntradaHa = {
  papel: "ativo",
  esteNome: "Servidor 1",
  outroNome: "Servidor 2",
  outroIp: "10.0.0.2",
  endereco: "https://Quadrante.Exemplo.com.br/",
  webhook: "",
  sshPorta: "",
  chaveOutro: `  ${CHAVE}\n`,
  trocaAutomatica: true,
};

test("entrada boa vira as linhas do quadrante-ha", () => {
  const r = validarConfigHa(ok);
  assert.ok("linhas" in r);
  assert.equal(
    r.linhas,
    `papel=ativo\neste_nome=Servidor 1\noutro_nome=Servidor 2\noutro_ip=10.0.0.2\nendereco=quadrante.exemplo.com.br\naviso_webhook=\nssh_porta=22\nchave_outro=${CHAVE}\ntroca_automatica=1\n`,
  );
});

test("recusa o que quebraria o ha.conf ou o stdin", () => {
  for (const nome of ['a"b', "a$b", "a`b", "a\\b", "a'b", "a\nb", ""]) {
    assert.ok("erro" in validarConfigHa({ ...ok, esteNome: nome }), JSON.stringify(nome));
  }
  assert.ok("erro" in validarConfigHa({ ...ok, outroNome: "Servidor 1" }));
  assert.ok("erro" in validarConfigHa({ ...ok, papel: "mestre" }));
  assert.ok("erro" in validarConfigHa({ ...ok, webhook: "https://exemplo.com/hook" }));
  assert.ok("erro" in validarConfigHa({ ...ok, chaveOutro: "ssh-ed25519 AAAA\nchave_outro=x" }));
  assert.ok("erro" in validarConfigHa({ ...ok, sshPorta: "70000" }));
  // troca automática sem endereço público: não dá para saber se o sistema está no ar
  assert.ok("erro" in validarConfigHa({ ...ok, endereco: "" }));
  assert.ok("linhas" in validarConfigHa({ ...ok, endereco: "", trocaAutomatica: false }));
});

test("IP", () => {
  assert.equal(ipValido("10.0.0.2"), true);
  assert.equal(ipValido("10.0.0.256"), false);
  assert.equal(ipValido("10.0.0"), false);
});

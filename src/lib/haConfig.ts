// Configuração da alta disponibilidade pela tela (Configurações › Alta disponibilidade).
// As mesmas regras do `quadrante-ha` (scripts/ha/quadrante-ha), que valida de novo como root.

export type EntradaHa = {
  papel: string;
  esteNome: string;
  outroNome: string;
  outroIp: string;
  endereco: string;
  webhook: string; // em branco: mantém o que já está gravado
  sshPorta: string;
  chaveOutro: string;
  trocaAutomatica: boolean;
};

const NOME = /^[^"\\$`'\u0000-\u001f\u007f]{1,40}$/;
const IP = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const WEBHOOK = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d{5,30}\/[A-Za-z0-9_-]{20,200}$/;
const CHAVE = /^ssh-ed25519 [A-Za-z0-9+/]{60,80}=*( [A-Za-z0-9@._-]{1,80})?$/;
const ENDERECO = /^[A-Za-z0-9.-]{0,253}$/;

export function ipValido(ip: string): boolean {
  const m = IP.exec(ip);
  return !!m && m.slice(1).every((o) => Number(o) <= 255);
}

// devolve as linhas "chave=valor" que o `quadrante-ha configurar-app` lê do stdin
export function validarConfigHa(e: EntradaHa): { erro: string } | { linhas: string } {
  const v = {
    papel: e.papel.trim(),
    esteNome: e.esteNome.trim(),
    outroNome: e.outroNome.trim(),
    outroIp: e.outroIp.trim(),
    endereco: e.endereco.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
    webhook: e.webhook.trim(),
    sshPorta: e.sshPorta.trim() || "22",
    chaveOutro: e.chaveOutro.trim().replace(/\s+/g, " "),
  };
  if (v.papel !== "ativo" && v.papel !== "reserva") return { erro: "Escolha se este servidor é o ativo ou a reserva." };
  if (!NOME.test(v.esteNome) || !NOME.test(v.outroNome)) {
    return { erro: "Nomes dos servidores: de 1 a 40 caracteres, sem aspas, \\, $ ou ` (ex.: Servidor 1 e Servidor 2)." };
  }
  if (v.esteNome === v.outroNome) return { erro: "Os dois servidores precisam de nomes diferentes." };
  if (!ipValido(v.outroIp)) return { erro: "IP do outro servidor inválido: o IP dele na VPN (ex.: 10.0.0.2)." };
  if (!ENDERECO.test(v.endereco)) return { erro: "Endereço público: só o nome (ex.: quadrante.movimentocampista.com.br)." };
  if (v.webhook && !WEBHOOK.test(v.webhook)) return { erro: "Webhook inválido: copie a URL do webhook do Discord (https://discord.com/api/webhooks/…)." };
  const porta = Number(v.sshPorta);
  if (!/^\d{1,5}$/.test(v.sshPorta) || porta < 1 || porta > 65535) return { erro: "Porta SSH inválida." };
  if (e.trocaAutomatica && !v.endereco) {
    return { erro: "A troca automática precisa do endereço público do sistema: é por ele que cada servidor sabe se o sistema está no ar." };
  }
  if (!CHAVE.test(v.chaveOutro)) return { erro: "Chave do outro servidor inválida: copie a linha inteira (ssh-ed25519 …) que aparece na tela dele." };
  const linhas = [
    `papel=${v.papel}`,
    `este_nome=${v.esteNome}`,
    `outro_nome=${v.outroNome}`,
    `outro_ip=${v.outroIp}`,
    `endereco=${v.endereco}`,
    `aviso_webhook=${v.webhook}`,
    `ssh_porta=${v.sshPorta}`,
    `chave_outro=${v.chaveOutro}`,
    `troca_automatica=${e.trocaAutomatica ? 1 : 0}`,
  ];
  return { linhas: linhas.join("\n") + "\n" };
}

export type InfoHa = {
  papel: "ativo" | "reserva" | null;
  chavePublica: string;
  esteNome: string | null;
  outroNome: string | null;
  outroIp: string | null;
  endereco: string | null;
  webhookConfigurado: boolean;
  sshPorta: string | null;
  litestreamInstalado: boolean;
  trocaAutomatica: boolean;
};

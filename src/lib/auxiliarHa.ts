// Chama o `quadrante-ha` (instalado pelo install.sh) por `sudo -n`, só nos subcomandos que a regra do sudo libera
// (scripts/quadrante-sudoers). Sem shell; os dados vão pelo stdin.
import { spawn } from "node:child_process";
import type { InfoHa } from "./haConfig";

const BASE = ["sudo", "-n", "/usr/local/sbin/quadrante-ha"];

export class ErroHa extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroHa";
  }
}

export function chamarHa(sub: "info" | "configurar-app" | "desativar" | "alternar", stdin = "", base: string[] = BASE): Promise<string> {
  return new Promise((resolve, reject) => {
    const [programa, ...args] = base;
    const p = spawn(programa, [...args, sub], { stdio: ["pipe", "pipe", "pipe"] });
    let saida = "";
    let erro = "";
    p.stdout.on("data", (d) => (saida += d));
    p.stderr.on("data", (d) => (erro += d));
    p.on("error", () => reject(new ErroHa("Não foi possível executar o quadrante-ha. Rode o instalador de novo neste servidor.")));
    p.on("close", (codigo) => {
      if (codigo === 0) return resolve(saida.trim());
      // o quadrante-ha escreve as mensagens para a pessoa como "✗ …" (sem segredos)
      const motivo = erro.trim().split("\n").slice(-1)[0]?.replace(/^✗\s*/, "");
      reject(new ErroHa(motivo || "O quadrante-ha falhou."));
    });
    p.stdin.on("error", () => {});
    p.stdin.end(stdin);
  });
}

// null = o quadrante-ha não está instalado (ou a regra do sudo ainda não foi atualizada pelo instalador)
export async function lerInfoHa(base?: string[]): Promise<InfoHa | null> {
  try {
    return JSON.parse(await chamarHa("info", "", base)) as InfoHa;
  } catch {
    return null;
  }
}

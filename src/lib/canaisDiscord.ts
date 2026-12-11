// Canais do Discord que recebem os alertas do sistema: um webhook por tipo de alerta, gravado no .env
// (Configurações › Alertas no Discord). Tipo sem canal próprio vai para o canal de Backup e operação e, se ele também
// não existir, para o de Erros. Sem dependências do Node: também é usado pelo instrumentation (edge).

export type CanalAlerta = "erros" | "liberacao" | "cerco" | "quadrante" | "operacao";

export const CANAIS: { id: CanalAlerta; env: string; nome: string; descricao: string; cor: number }[] = [
  {
    id: "erros",
    env: "DISCORD_WEBHOOK_URL",
    nome: "Erros do sistema",
    descricao: "Os mesmos erros que vão para o Sentry (servidor e navegador).",
    cor: 0xfe0113,
  },
  {
    id: "liberacao",
    env: "DISCORD_WEBHOOK_LIBERACAO",
    nome: "Liberação de servos",
    descricao: "Pedido de liberação de servo que já serve em outra missão, com o código de 6 dígitos (válido por 24 horas).",
    cor: 0xff7d01,
  },
  {
    id: "cerco",
    env: "DISCORD_WEBHOOK_CERCO",
    nome: "Cerco de Jericó",
    descricao: "Cada servo que escolhe um horário no link público do Cerco.",
    cor: 0x9c4e9a,
  },
  {
    id: "quadrante",
    env: "DISCORD_WEBHOOK_QUADRANTE",
    nome: "Mudanças no Quadrante",
    descricao: "Servo adicionado, disse sim, disse não, desistiu, mudou de setor ou foi excluído.",
    cor: 0x034cab,
  },
  {
    id: "operacao",
    env: "DISCORD_WEBHOOK_OPERACAO",
    nome: "Backup e operação",
    descricao: "Backup diário que falhou ou está atrasado. Também recebe os tipos que não têm canal próprio.",
    cor: 0x6eab06,
  },
];

export const canal = (id: CanalAlerta) => CANAIS.find((c) => c.id === id)!;

// webhook que recebe este tipo de alerta: o próprio; senão o de operação; senão o de erros
export function webhookDoCanal(id: CanalAlerta, env: Record<string, string | undefined> = process.env): string | null {
  const ordem: CanalAlerta[] = [id, "operacao", "erros"];
  for (const c of ordem) {
    const url = env[canal(c).env];
    if (url) return url;
  }
  return null;
}

// de qual canal o alerta vai sair, para mostrar na tela ("vai para Backup e operação")
export function destinoDoCanal(id: CanalAlerta, env: Record<string, string | undefined> = process.env): CanalAlerta | null {
  for (const c of [id, "operacao", "erros"] as CanalAlerta[]) if (env[canal(c).env]) return c;
  return null;
}

import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// Cabeçalhos de segurança. A CSP aqui cobre só frame-ancestors (anti-clickjacking): uma CSP completa
// para scripts exige nonce por requisição e fica para um passo à parte.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // sem includeSubDomains: o domínio raiz tem outros sistemas
  { key: "Strict-Transport-Security", value: "max-age=15552000" },
];

const nextConfig: NextConfig = {
  // A atualização pela interface compila em outra pasta (QUADRANTE_DIST_DIR=.next-novo) enquanto o sistema
  // segue no ar com a .next atual; no fim as pastas são trocadas e o app reinicia. Sem a variável, usa .next.
  distDir: process.env.QUADRANTE_DIST_DIR || ".next",
  // nesse build, a checagem de tipos não pode ler a .next da versão no ar (ver tsconfig.atualizacao.json)
  typescript: { tsconfigPath: process.env.QUADRANTE_DIST_DIR ? "tsconfig.atualizacao.json" : "tsconfig.json" },
  poweredByHeader: false,
  // Nos servidores, quem compila são os scripts (botão "Atualizar o sistema", instalador, reserva), sem ninguém no
  // terminal: o lembrete de atualização de segurança do Next interromperia o build e travaria a atualização. Eles
  // marcam QUADRANTE_BUILD_SERVIDOR=1; no computador de desenvolvimento o lembrete continua (padrão "security").
  experimental: { agentUpgrade: process.env.QUADRANTE_BUILD_SERVIDOR === "1" ? false : "security" },
  // a tela Fichas online saiu (o acompanhamento é no app dos núcleos): endereços salvos vão para Fichas
  async redirects() {
    return [
      { source: "/fichas/online", destination: "/fichas", permanent: false },
      { source: "/fichas/online/:id", destination: "/fichas", permanent: false },
      // Missões e Usuários viraram abas de Configurações (a edição de cada um continua em /missoes/:id e /usuarios/:id)
      { source: "/missoes", destination: "/configuracoes?aba=missoes", permanent: false },
      { source: "/usuarios", destination: "/configuracoes?aba=usuarios", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
    ];
  },
};

// Sem SENTRY_AUTH_TOKEN o build não envia source maps (os erros chegam, só que minificados).
export default withSentryConfig(nextConfig, {
  org: "acampamentos",
  project: "quadrantes",
  silent: true,
  telemetry: false,
});

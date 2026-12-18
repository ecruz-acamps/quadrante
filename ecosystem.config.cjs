// PM2: roda o Next direto (sem o wrapper do npm) para que o processo filho
// morra junto com o PM2 e não fique segurando a porta 4008 (EADDRINUSE).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- arquivo CommonJS, lido pelo pm2
const os = require("node:os");

// Memória: no teste de carga (20 a 40 pessoas no Quadrante de Servos ao mesmo tempo) o processo passou de 1 GB, e o
// limite antigo de 600 MB fazia o pm2 reiniciar o sistema no pico (todos recebiam 502 por alguns segundos).
// Agora o Node tem um teto para o heap (o coletor de lixo trabalha antes de chegar lá) e o pm2 só reinicia bem acima
// dele, como último recurso contra vazamento. Os dois valores seguem a memória da máquina: 60% da RAM, entre 700 MB
// e 1 GB, e o heap 300 MB abaixo disso, entre 384 e 512 MB (o resto do processo, fora do heap, fica em torno de 150 a
// 250 MB). Medido com 20 pessoas nas telas mais pesadas e 100 no Cerco: o heap passou de 300 MB só em picos, e com
// teto de 512 MB não houve erro nem lentidão a mais (com 384 MB o Cerco chegou a demorar).
// MALLOC_ARENA_MAX=2: o processo tem umas 20 linhas de execução (Node e o motor do Prisma) e, sem isto, a memória
// fora do heap se espalha em uma área por linha e não volta; no mesmo teste o pico caiu de 600-690 MB para 480-560 MB.
// Estes valores só valem depois de: pm2 startOrReload ecosystem.config.cjs --update-env (o instalador faz isso).
const ramMB = Math.floor(os.totalmem() / 1024 / 1024);
const reiniciarMB = Math.min(1024, Math.max(700, Math.floor(ramMB * 0.6)));
const heapMB = Math.max(384, Math.min(512, reiniciarMB - 300));

module.exports = {
  apps: [
    {
      name: "quadrante",
      cwd: __dirname, // a pasta onde o ecosystem.config.cjs está (o instalador usa /opt/quadrante)
      script: "node_modules/next/dist/bin/next",
      args: "start -p 4008",
      node_args: `--max-old-space-size=${heapMB}`,
      env: { NODE_ENV: "production", MALLOC_ARENA_MAX: "2" },
      autorestart: true,
      max_memory_restart: `${reiniciarMB}M`, // último recurso contra vazamento (parado, usa ~200-300 MB)
      max_restarts: 10,
      min_uptime: "15s",
      restart_delay: 3000,
      kill_timeout: 8000,
    },
  ],
};

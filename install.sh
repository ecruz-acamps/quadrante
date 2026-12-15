#!/usr/bin/env bash
# ============================================================================
#  Instalador do Quadrante — um único comando, num Debian 12 (ou Ubuntu) limpo:
#
#    curl -fsSL https://raw.githubusercontent.com/ecruz-acamps/quadrante/main/install.sh | sudo bash
#
#  Rodar de novo ATUALIZA o sistema: não troca segredos nem apaga o banco.
#  Variáveis opcionais: QUADRANTE_DIR (/opt/quadrante), QUADRANTE_REPO, QUADRANTE_BRANCH (main)
# ============================================================================
set -euo pipefail

DIR="${QUADRANTE_DIR:-/opt/quadrante}"
REPO="${QUADRANTE_REPO:-https://github.com/ecruz-acamps/quadrante.git}"
BRANCH="${QUADRANTE_BRANCH:-main}"
USUARIO=quadrante
PORTA=4008
LOG=/var/log/quadrante/instalacao.log
# alta disponibilidade (scripts/ha): "ativo", "reserva" ou vazio (servidor único, como sempre foi)
PAPEL_HA=$(cat /etc/quadrante-ha/papel 2>/dev/null || true)

verde() { printf '\033[1;32m%s\033[0m\n' "$*"; }
etapa() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
aviso() { printf '\033[1;33m⚠ %s\033[0m\n' "$*"; }
erro() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || erro "Rode como administrador: curl -fsSL …/install.sh | sudo bash"
# começa numa pasta que todos alcançam: os comandos do usuário do app (npm, pm2) herdam a pasta atual, e a pasta de
# quem rodou o sudo (p.ex. /home/fulano, fechada) faria o pm2 falhar com EACCES
cd /
command -v apt-get >/dev/null || erro "Este instalador é para Debian/Ubuntu (usa apt-get)."

# roda um comando como o usuário do sistema, com a casa dele (npm e pm2 guardam dados lá)
como_app() { runuser -u "$USUARIO" -- env HOME="/home/$USUARIO" QUADRANTE_BUILD_SERVIDOR=1 "$@"; }

cat <<'BANNER'

  ┌──────────────────────────────────────────────────┐
  │   Quadrante · Movimento Campista                  │
  │   Instalação                                      │
  └──────────────────────────────────────────────────┘
BANNER

etapa "1/9 · Programas do sistema"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg openssl tar cron sudo sqlite3 openssh-client util-linux >/dev/null
verde "✓ git, curl, gpg, cron, sudo e sqlite3 prontos"

etapa "2/9 · Node 22 e pm2"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" != 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null 2>&1
  apt-get install -y -qq nodejs >/dev/null
fi
command -v pm2 >/dev/null || npm install -g pm2 >/dev/null 2>&1
verde "✓ Node $(node -v) e pm2 $(pm2 -v 2>/dev/null | tail -n 1)"

etapa "3/9 · Usuário do sistema"
id "$USUARIO" >/dev/null 2>&1 || useradd --system --create-home --home-dir "/home/$USUARIO" --shell /usr/sbin/nologin "$USUARIO"
install -d -o "$USUARIO" -g "$USUARIO" /var/log/quadrante
: >> "$LOG"
verde "✓ usuário '$USUARIO' e /var/log/quadrante"

etapa "4/9 · Código em $DIR"
ATUALIZANDO=""
RODANDO="" # a versão compilada que está no ar (gravada no build)
if [ -d "$DIR/.git" ]; then
  ATUALIZANDO=1
  RODANDO=$(cat "$DIR/.next/QUADRANTE_VERSAO" 2>/dev/null || true)
  BANCO="$DIR/prisma/quadrante.db"
  if [ -s "$BANCO" ]; then
    COPIA="$BANCO.bak-antes-deploy-$(date +%Y%m%d-%H%M)"
    rm -f "$COPIA"
    # VACUUM INTO (o banco fica em modo WAL; um `cp` perderia o que ainda está no -wal). Sem node_modules, cai no cp.
    if [ -x "$DIR/node_modules/.bin/tsx" ] && [ -f "$DIR/scripts/copia-banco.ts" ]; then
      como_app bash -c "cd '$DIR' && ./node_modules/.bin/tsx scripts/copia-banco.ts '$BANCO' '$COPIA'" || erro "Não foi possível copiar o banco antes de atualizar."
    else
      cp -p "$BANCO" "$COPIA"
    fi
    echo "Cópia de segurança do banco: $COPIA"
  fi
  # o Next reescreve o tsconfig ao compilar em outra pasta: volta ao do git para o pull não travar (como no atualizar.sh)
  como_app git -C "$DIR" checkout -q -- tsconfig.json tsconfig.atualizacao.json 2>/dev/null || true
  como_app git -C "$DIR" fetch -q origin "$BRANCH"
  como_app git -C "$DIR" checkout -q "$BRANCH"
  como_app git -C "$DIR" pull -q --ff-only origin "$BRANCH"
else
  mkdir -p "$DIR"
  chown "$USUARIO:$USUARIO" "$DIR"
  como_app git clone -q --branch "$BRANCH" "$REPO" "$DIR"
fi
verde "✓ código atualizado ($(como_app git -C "$DIR" rev-parse --short HEAD))"

etapa "5/9 · Configuração (.env)"
if [ ! -f "$DIR/.env" ]; then
  H=$(openssl rand -hex 6 | tr 'a-f' 'A-F')
  (
    umask 077
    {
      echo 'DATABASE_URL="file:./quadrante.db"'
      echo "AUTH_SECRET=\"$(openssl rand -hex 32)\""
      echo "RESTAURACAO_CODIGO=\"${H:0:4}-${H:4:4}-${H:8:4}\""
      # acesso por HTTP na rede local: sem isto o navegador descarta o cookie de login. Ligar o túnel remove esta linha.
      echo 'COOKIE_SECURE="false"'
    } > "$DIR/.env"
  )
  chown "$USUARIO:$USUARIO" "$DIR/.env"
  chmod 600 "$DIR/.env"
  verde "✓ .env criado"
else
  verde "✓ .env já existe (mantido como está)"
fi

etapa "6/9 · Dependências, banco e build (alguns minutos; detalhes em $LOG)"
# temporários de uma promoção da alta disponibilidade (são do root): o build lê a pasta do projeto e pararia neles
rm -f "$DIR"/prisma/*.promover-novo*
VERSAO=$(como_app git -C "$DIR" rev-parse HEAD)
NAO_REINICIAR=""
# migrações com o sistema no ar: o prisma migrate deploy exige o banco só para ele, o que o modo WAL não deixa
# enquanto o app e a réplica estão ligados; o script aplica com uma conexão comum (veja scripts/migrar-banco.mjs)
MIGRAR='node --no-warnings scripts/migrar-banco.mjs'
if [ -n "$ATUALIZANDO" ] && [ -s "$DIR/.next/BUILD_ID" ] && [ -d "$DIR/node_modules" ] && [ "$RODANDO" = "$VERSAO" ]; then
  # esta versão já está compilada e no ar (p.ex. pelo botão "Atualizar o sistema"): não mexe em nada do app
  como_app bash -c "cd '$DIR' && $MIGRAR" >> "$LOG" 2>&1 || erro "As migrações do banco falharam. O registro está em $LOG"
  NAO_REINICIAR=1
  verde "✓ versão ${VERSAO:0:7} já compilada e no ar: nada a refazer (o sistema seguiu funcionando)"
elif [ -n "$ATUALIZANDO" ] && [ -s "$DIR/.next/BUILD_ID" ]; then
  # sistema no ar: compila ao lado (.next-novo) e só troca no fim, como o botão "Atualizar o sistema".
  # Se algo falhar, o sistema segue no ar com a versão anterior.
  mudou() { [ -z "$RODANDO" ] || ! como_app git -C "$DIR" diff --quiet "$RODANDO" "$VERSAO" -- "$@" 2>/dev/null; }
  PASSOS="true"
  if [ ! -d "$DIR/node_modules" ] || mudou package-lock.json; then PASSOS="npm ci --no-audit --no-fund && npx prisma generate"
  elif mudou prisma/schema.prisma; then PASSOS="npx prisma generate"; fi
  if ! como_app bash -c "cd '$DIR' && $PASSOS && $MIGRAR && rm -rf .next-novo && { QUADRANTE_DIST_DIR=.next-novo npm run build || QUADRANTE_DIST_DIR=.next-novo npm run build; }" >> "$LOG" 2>&1 \
      || ! { como_app git -C "$DIR" checkout -q -- tsconfig.json tsconfig.atualizacao.json 2>/dev/null; [ -s "$DIR/.next-novo/BUILD_ID" ]; }; then
    rm -rf "$DIR/.next-novo"
    tail -n 40 "$LOG"
    erro "Falha ao preparar a versão nova. O sistema continua no ar com a versão anterior. O registro completo está em $LOG"
  fi
  echo "$VERSAO" > "$DIR/.next-novo/QUADRANTE_VERSAO"; chown "$USUARIO:$USUARIO" "$DIR/.next-novo/QUADRANTE_VERSAO"
  rm -rf "$DIR/.next-antigo"
  mv "$DIR/.next" "$DIR/.next-antigo" && mv "$DIR/.next-novo" "$DIR/.next"
  verde "✓ versão ${VERSAO:0:7} compilada ao lado e trocada (a anterior ficou em .next-antigo)"
else
  # instalação nova
  if ! como_app bash -c "cd '$DIR' && npm ci --no-audit --no-fund && npx prisma generate && $MIGRAR && { npm run build || npm run build; } && git rev-parse HEAD > .next/QUADRANTE_VERSAO" >> "$LOG" 2>&1; then
    tail -n 40 "$LOG"
    erro "Falha ao preparar o sistema. O registro completo está em $LOG"
  fi
  verde "✓ dependências, banco e build prontos"
fi
# (o build é tentado duas vezes: o Next às vezes para na primeira com um aviso e segue na segunda)
# liga (ou recarrega) o sistema no pm2; se nada mudou e ele já está no ar, deixa como está
iniciar_app() {
  if [ -n "$NAO_REINICIAR" ] && como_app pm2 describe quadrante >/dev/null 2>&1; then return 0; fi
  como_app pm2 startOrReload "$DIR/ecosystem.config.cjs" --update-env >> "$LOG" 2>&1
  como_app pm2 save >> "$LOG" 2>&1
}

etapa "7/9 · Iniciando o sistema (pm2, porta $PORTA)"
if [ "$PAPEL_HA" = reserva ]; then
  verde "✓ servidor RESERVA da alta disponibilidade: o sistema fica parado aqui (quadrante-ha estado)"
elif [ -n "$PAPEL_HA" ]; then
  iniciar_app
  verde "✓ sistema no ar (alta disponibilidade: quem o liga no boot é o quadrante-ha)"
else
iniciar_app
if env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$USUARIO" --hp "/home/$USUARIO" >> "$LOG" 2>&1; then
  verde "✓ o sistema volta sozinho após reiniciar a máquina"
else
  aviso "Não foi possível ativar o início automático (pm2 startup). Sem systemd isto é esperado; no servidor real rode: sudo env PATH=\$PATH:/usr/bin pm2 startup systemd -u $USUARIO --hp /home/$USUARIO"
fi
fi

etapa "8/9 · Agendamento dos backups (cron)"
# com alta disponibilidade, só o servidor ATIVO faz backup e dá o alarme (sem o arquivo de papel: servidor único)
SO_ATIVO="[ \"\$(cat /etc/quadrante-ha/papel 2>/dev/null || echo ativo)\" = ativo ]"
BLOCO=$(cat <<CRON
# >>> quadrante >>>
PATH=/usr/bin:/bin
0 3 * * * $SO_ATIVO && grep -q '^BACKUP_PASSPHRASE=' $DIR/.env && cd $DIR && ./node_modules/.bin/tsx scripts/backup-to-drive.ts >> /var/log/quadrante/backup.log 2>&1
0 9 * * * $SO_ATIVO && grep -q '^BACKUP_PASSPHRASE=' $DIR/.env && cd $DIR && ./node_modules/.bin/tsx scripts/verificar-backup.ts >> /var/log/quadrante/backup.log 2>&1
# <<< quadrante <<<
CRON
)
ATUAL=$(crontab -u "$USUARIO" -l 2>/dev/null | sed '/# >>> quadrante >>>/,/# <<< quadrante <<</d' || true)
printf '%s\n%s\n' "$ATUAL" "$BLOCO" | crontab -u "$USUARIO" -
verde "✓ backup às 03:00 e alarme de silêncio às 09:00 (só agem depois que o .env tiver BACKUP_PASSPHRASE)"

etapa "9/9 · Preparando o acesso pela internet (túnel Cloudflare, desligado por enquanto)"
# O túnel é ligado depois, em Configurações. Aqui só deixamos tudo pronto: cloudflared, auxiliar e regra do sudo.
if ! command -v cloudflared >/dev/null; then
  if ( mkdir -p --mode=0755 /usr/share/keyrings \
      && curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg \
      && echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' > /etc/apt/sources.list.d/cloudflared.list \
      && apt-get update -qq && apt-get install -y -qq cloudflared >/dev/null ) >> "$LOG" 2>&1; then
    verde "✓ cloudflared instalado"
  else
    aviso "Não foi possível instalar o cloudflared agora (detalhes em $LOG). Rode este instalador de novo antes de ligar o túnel."
  fi
fi
# Componentes de root (auxiliar do túnel, regra do sudo, alta disponibilidade: quadrante-ha, Litestream, etcd e os
# serviços). Depois desta instalação, cada "Atualizar o sistema" pela tela os mantém em dia sozinho
# (scripts/quadrante-sistema), a partir do repositório abaixo.
install -d -m 700 /etc/quadrante
printf '%s\n' "$REPO" > /etc/quadrante/repositorio && chmod 600 /etc/quadrante/repositorio
if QUADRANTE_LOG="$LOG" bash "$DIR/scripts/instalar-componentes.sh" "$DIR" | sed 's/^/  /'; then
  verde "✓ componentes do servidor prontos: auxiliar do túnel, regra do sudo e alta disponibilidade (nada liga sozinho)"
else
  aviso "Alguns componentes do servidor não foram instalados (detalhes em $LOG). O sistema funciona; rode o instalador de novo depois."
fi
if [ -n "$PAPEL_HA" ]; then verde "✓ alta disponibilidade: este servidor é o $PAPEL_HA (quadrante-ha estado)"; fi

FUSO=$(cat /etc/timezone 2>/dev/null || timedatectl show -p Timezone --value 2>/dev/null || true)
[ "$FUSO" = "America/Sao_Paulo" ] || aviso "O fuso do servidor é '${FUSO:-desconhecido}'. Os horários do cron seguem o relógio do servidor; para o horário de Brasília: sudo timedatectl set-timezone America/Sao_Paulo"

IP=$(hostname -I 2>/dev/null | awk '{print $1}')
CODIGO=$(grep '^RESTAURACAO_CODIGO=' "$DIR/.env" 2>/dev/null | cut -d'"' -f2 || true)
echo
echo "════════════════════════════════════════════════════════════"
if [ -n "$CODIGO" ]; then
  echo "  ✓ Quadrante instalado. Abra no navegador (rede local):"
  echo "      http://${IP:-IP-DO-SERVIDOR}:$PORTA/restaurar"
  echo "    Código de restauração (uso único): $CODIGO"
  echo "    Envie o backup (OneDrive, pasta Backups) e a senha dele (BACKUP_PASSPHRASE)."
  echo "    Depois de restaurar, ligue o acesso pela internet em Configurações."
else
  echo "  ✓ Quadrante atualizado: http://${IP:-IP-DO-SERVIDOR}:$PORTA"
fi
echo "════════════════════════════════════════════════════════════"

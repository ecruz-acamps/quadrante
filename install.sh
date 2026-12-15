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
command -v apt-get >/dev/null || erro "Este instalador é para Debian/Ubuntu (usa apt-get)."

# roda um comando como o usuário do sistema, com a casa dele (npm e pm2 guardam dados lá)
como_app() { runuser -u "$USUARIO" -- env HOME="/home/$USUARIO" "$@"; }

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
if [ -d "$DIR/.git" ]; then
  ATUALIZANDO=1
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
if ! como_app bash -c "cd '$DIR' && npm ci --no-audit --no-fund && npx prisma generate && npx prisma migrate deploy && npm run build && git rev-parse HEAD > .next/QUADRANTE_VERSAO" >> "$LOG" 2>&1; then
  tail -n 40 "$LOG"
  erro "Falha ao preparar o sistema. O registro completo está em $LOG"
fi
verde "✓ dependências, banco e build prontos"

etapa "7/9 · Iniciando o sistema (pm2, porta $PORTA)"
if [ "$PAPEL_HA" = reserva ]; then
  verde "✓ servidor RESERVA da alta disponibilidade: o sistema fica parado aqui (quadrante-ha estado)"
elif [ -n "$PAPEL_HA" ]; then
  como_app pm2 startOrReload "$DIR/ecosystem.config.cjs" --update-env >> "$LOG" 2>&1
  como_app pm2 save >> "$LOG" 2>&1
  verde "✓ sistema no ar (alta disponibilidade: quem o liga no boot é o quadrante-ha)"
else
como_app pm2 startOrReload "$DIR/ecosystem.config.cjs" --update-env >> "$LOG" 2>&1
como_app pm2 save >> "$LOG" 2>&1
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
install -m 755 -o root -g root "$DIR/scripts/quadrante-tunel" /usr/local/sbin/quadrante-tunel
install -m 644 -o root -g root "$DIR/scripts/quadrante-cloudflared.service" /etc/systemd/system/quadrante-cloudflared.service
# a regra do sudo é validada antes de valer (arquivo com ponto no nome é ignorado pelo sudo até ser renomeado)
install -m 440 -o root -g root "$DIR/scripts/quadrante-sudoers" /etc/sudoers.d/quadrante.novo
if visudo -cf /etc/sudoers.d/quadrante.novo >/dev/null; then
  mv /etc/sudoers.d/quadrante.novo /etc/sudoers.d/quadrante
else
  rm -f /etc/sudoers.d/quadrante.novo
  erro "A regra do sudo do túnel é inválida; nada foi alterado em /etc/sudoers.d."
fi
verde "✓ auxiliar do túnel e regra do sudo prontos (túnel desligado)"

# Alta disponibilidade: deixa as peças instaladas (nada liga sozinho). Para usar: quadrante-ha configurar
# (passo a passo em docs/alta-disponibilidade.md).
LITESTREAM_VERSAO=0.3.13
ARQ_DEB=$(dpkg --print-architecture 2>/dev/null || echo amd64)
case "$ARQ_DEB" in
  amd64) LITESTREAM_SHA=9b05043523c1fb1c4f9800623adf0015683da7fdd55e19b9fe5d28f63fae96b4 ;;
  arm64) LITESTREAM_SHA=073aceebd2bbd58213aad2e05fdf4667ff4ca1140d0be6df308859798c74e8e8 ;;
  *) LITESTREAM_SHA="" ;;
esac
if [ "$(litestream version 2>/dev/null)" != "v$LITESTREAM_VERSAO" ] && [ -n "$LITESTREAM_SHA" ]; then
  DEB=$(mktemp --suffix=.deb)
  if curl -fsSL -o "$DEB" "https://github.com/benbjohnson/litestream/releases/download/v$LITESTREAM_VERSAO/litestream-v$LITESTREAM_VERSAO-linux-$ARQ_DEB.deb" >> "$LOG" 2>&1 \
      && echo "$LITESTREAM_SHA  $DEB" | sha256sum -c --quiet - >> "$LOG" 2>&1 \
      && dpkg -i "$DEB" >> "$LOG" 2>&1; then
    verde "✓ Litestream $LITESTREAM_VERSAO instalado (réplica do banco da alta disponibilidade)"
  else
    aviso "Não foi possível instalar o Litestream agora (detalhes em $LOG). Só é preciso para a alta disponibilidade."
  fi
  rm -f "$DEB"
fi
install -m 755 -o root -g root "$DIR/scripts/ha/quadrante-ha" /usr/local/sbin/quadrante-ha
for u in quadrante-ha-boot.service quadrante-ha-tick.service quadrante-ha-tick.timer quadrante-litestream.service; do
  install -m 644 -o root -g root "$DIR/scripts/ha/systemd/$u" "/etc/systemd/system/$u"
done
systemctl daemon-reload 2>/dev/null || true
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

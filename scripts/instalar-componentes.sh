#!/usr/bin/env bash
# =====================================================================================================================
#  Componentes do servidor (o que roda como root, fora da pasta do app): auxiliar do túnel, regra do sudo, alta
#  disponibilidade (quadrante-ha, Litestream, etcd e os serviços do systemd) e o próprio quadrante-sistema.
#
#  Quem chama (sempre como root):
#    - install.sh, com a pasta do código que acabou de baixar;
#    - quadrante-sistema componentes, depois de cada atualização pela tela, com uma cópia do código só do root
#      (/var/lib/quadrante-componentes), na versão que o app acabou de baixar.
#  Uso: instalar-componentes.sh <pasta do código>
#
#  Não liga nada que estava desligado: só troca os arquivos e reinicia o que já estava rodando e mudou.
# =====================================================================================================================
set -uo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

ORIGEM="${1:?uso: instalar-componentes.sh <pasta do código>}"
LOG="${QUADRANTE_LOG:-/var/log/quadrante/instalacao.log}"
[ "$(id -u)" = 0 ] || { echo "instalar-componentes: precisa rodar como root" >&2; exit 2; }
[ -f "$ORIGEM/scripts/ha/quadrante-ha" ] || { echo "instalar-componentes: $ORIGEM não parece o código do Quadrante" >&2; exit 2; }
mkdir -p "$(dirname "$LOG")"; : >> "$LOG"

ok() { printf '✓ %s\n' "$*"; }
aviso() { printf '⚠ %s\n' "$*"; }
FALHAS=0
mudou_unidade="" reiniciar=()

# copia trocando de uma vez (arquivo novo + rename): quem está rodando o arquivo antigo (o tick, o guarda) não se perde
instalar() { # modo origem destino
  local modo="$1" de="$2" para="$3"
  if [ -f "$para" ] && cmp -s "$de" "$para"; then return 1; fi
  install -m "$modo" -o root -g root "$de" "$para.novo" && mv -f "$para.novo" "$para"
}

# ---------- programas do sistema que a alta disponibilidade usa (só instala o que falta) ----------
FALTAM=()
for pkg in sqlite3 openssh-client util-linux openssl curl tar; do
  dpkg -s "$pkg" >/dev/null 2>&1 || FALTAM+=("$pkg")
done
if [ ${#FALTAM[@]} -gt 0 ]; then
  if DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${FALTAM[@]}" >> "$LOG" 2>&1 \
      || { apt-get update -qq >> "$LOG" 2>&1 && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${FALTAM[@]}" >> "$LOG" 2>&1; }; then
    ok "programas instalados: ${FALTAM[*]}"
  else
    aviso "não consegui instalar: ${FALTAM[*]} (detalhes em $LOG)"; FALHAS=$((FALHAS + 1))
  fi
fi

# ---------- auxiliares de root e a regra do sudo ----------
instalar 755 "$ORIGEM/scripts/quadrante-tunel" /usr/local/sbin/quadrante-tunel && ok "auxiliar do túnel atualizado"
instalar 755 "$ORIGEM/scripts/quadrante-sistema" /usr/local/sbin/quadrante-sistema && ok "quadrante-sistema atualizado"
instalar 755 "$ORIGEM/scripts/ha/quadrante-ha" /usr/local/sbin/quadrante-ha && { ok "quadrante-ha atualizado"; reiniciar+=(quadrante-ha-guarda); }
if instalar 644 "$ORIGEM/scripts/quadrante-cloudflared.service" /etc/systemd/system/quadrante-cloudflared.service; then mudou_unidade=1; fi
# a regra do sudo só vale depois de validada (arquivo com ponto no nome é ignorado pelo sudo até ser renomeado)
if ! cmp -s "$ORIGEM/scripts/quadrante-sudoers" /etc/sudoers.d/quadrante; then
  install -m 440 -o root -g root "$ORIGEM/scripts/quadrante-sudoers" /etc/sudoers.d/quadrante.novo
  if visudo -cf /etc/sudoers.d/quadrante.novo >/dev/null 2>&1; then
    mv -f /etc/sudoers.d/quadrante.novo /etc/sudoers.d/quadrante; ok "regra do sudo atualizada"
  else
    rm -f /etc/sudoers.d/quadrante.novo; aviso "a regra do sudo nova é inválida; mantive a anterior"; FALHAS=$((FALHAS + 1))
  fi
fi

# ---------- serviços da alta disponibilidade ----------
for u in quadrante-ha-boot.service quadrante-ha-tick.service quadrante-ha-tick.timer quadrante-litestream.service \
         quadrante-etcd.service quadrante-ha-guarda.service; do
  if instalar 644 "$ORIGEM/scripts/ha/systemd/$u" "/etc/systemd/system/$u"; then mudou_unidade=1; reiniciar+=("${u%.service}"); fi
done

ARQ=$(dpkg --print-architecture 2>/dev/null || echo amd64)

# ---------- Litestream (réplica do banco) ----------
LITESTREAM_VERSAO=0.3.13
case "$ARQ" in
  amd64) LITESTREAM_SHA=9b05043523c1fb1c4f9800623adf0015683da7fdd55e19b9fe5d28f63fae96b4 ;;
  arm64) LITESTREAM_SHA=073aceebd2bbd58213aad2e05fdf4667ff4ca1140d0be6df308859798c74e8e8 ;;
  *) LITESTREAM_SHA="" ;;
esac
if [ "$(litestream version 2>/dev/null)" != "v$LITESTREAM_VERSAO" ] && [ -n "$LITESTREAM_SHA" ]; then
  DEB=$(mktemp --suffix=.deb)
  if curl -fsSL -o "$DEB" "https://github.com/benbjohnson/litestream/releases/download/v$LITESTREAM_VERSAO/litestream-v$LITESTREAM_VERSAO-linux-$ARQ.deb" >> "$LOG" 2>&1 \
      && echo "$LITESTREAM_SHA  $DEB" | sha256sum -c --quiet - >> "$LOG" 2>&1 \
      && dpkg -i "$DEB" >> "$LOG" 2>&1; then
    ok "Litestream $LITESTREAM_VERSAO instalado"; reiniciar+=(quadrante-litestream)
  else
    aviso "não consegui instalar o Litestream (detalhes em $LOG)"; FALHAS=$((FALHAS + 1))
  fi
  rm -f "$DEB"
fi

# ---------- etcd (voto da alta disponibilidade com testemunha) ----------
ETCD_VERSAO=3.6.17
case "$ARQ" in
  amd64) ETCD_SHA=5c6365e03d0c81f605458f3f9a115f6daaebca08d1fb42d3ab0f1a38fd30909c ;;
  arm64) ETCD_SHA=cb49ad3c3a722957c8ddfd77870539f7db89d00c2a970c014dead2cb62792814 ;;
  *) ETCD_SHA="" ;;
esac
if [ "$(etcd --version 2>/dev/null | awk '/^etcd Version/{print $3}')" != "$ETCD_VERSAO" ] && [ -n "$ETCD_SHA" ]; then
  T=$(mktemp -d)
  E="etcd-v$ETCD_VERSAO-linux-$ARQ"
  if curl -fsSL -o "$T/etcd.tgz" "https://github.com/etcd-io/etcd/releases/download/v$ETCD_VERSAO/$E.tar.gz" >> "$LOG" 2>&1 \
      && echo "$ETCD_SHA  $T/etcd.tgz" | sha256sum -c --quiet - >> "$LOG" 2>&1 \
      && tar xzf "$T/etcd.tgz" -C "$T" \
      && install -m 755 "$T/$E/etcd" /usr/local/bin/etcd.novo && mv -f /usr/local/bin/etcd.novo /usr/local/bin/etcd \
      && install -m 755 "$T/$E/etcdctl" /usr/local/bin/etcdctl.novo && mv -f /usr/local/bin/etcdctl.novo /usr/local/bin/etcdctl; then
    ok "etcd $ETCD_VERSAO instalado"; reiniciar+=(quadrante-etcd)
  else
    aviso "não consegui instalar o etcd (detalhes em $LOG)"; FALHAS=$((FALHAS + 1))
  fi
  rm -rf "$T"
fi

# ---------- recarrega e reinicia só o que já estava rodando ----------
[ -n "$mudou_unidade" ] && systemctl daemon-reload >/dev/null 2>&1
for s in $(printf '%s\n' "${reiniciar[@]}" | sort -u); do
  case "$s" in quadrante-ha-boot|quadrante-ha-tick) continue ;; esac # oneshot: a próxima execução já usa o novo
  if systemctl is-active --quiet "$s" 2>/dev/null; then
    systemctl try-restart "$s" >/dev/null 2>&1 && ok "$s reiniciado"
  fi
done

if [ "$FALHAS" -gt 0 ]; then echo "componentes: $FALHAS item(ns) com problema"; exit 1; fi
echo "componentes em dia"

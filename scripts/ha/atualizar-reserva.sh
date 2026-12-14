#!/usr/bin/env bash
# Atualiza o Quadrante da RESERVA para a mesma versão do ativo (chamado pelo quadrante-ha tick, como o usuário do app).
# Diferente do scripts/atualizar.sh: NÃO roda migrações (o banco da reserva é a réplica do ativo; quem migra é o
# `quadrante-ha promover`) e compila direto na .next, porque na reserva o sistema está parado.
#   atualizar-reserva.sh <commit do ativo>
set -euo pipefail
ALVO="${1:?uso: atualizar-reserva.sh <commit>}"
[[ "$ALVO" =~ ^[0-9a-f]{7,40}$ ]] || { echo "commit inválido: $ALVO" >&2; exit 2; }
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$DIR"
unset NODE_ENV # sem isto o npm ci pularia as dependências de build

echo "== reserva: atualizando para ${ALVO:0:7} ($(date '+%Y-%m-%d %H:%M:%S')) =="
ANTES="$(git rev-parse HEAD)"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
git fetch -q origin "$BRANCH"
git cat-file -e "$ALVO^{commit}" 2>/dev/null || { echo "o commit ${ALVO:0:7} não está no repositório (ainda)"; exit 1; }
git merge -q --ff-only "$ALVO"
if ! git diff --quiet "$ANTES" "$ALVO" -- package-lock.json; then npm ci --no-audit --no-fund; fi
npx prisma generate
rm -rf .next
npm run build
git checkout -q -- tsconfig.json tsconfig.atualizacao.json 2>/dev/null || true
git rev-parse HEAD > .next/QUADRANTE_VERSAO
echo "== reserva atualizada: $(git rev-parse --short HEAD) =="

#!/usr/bin/env bash
# Atualiza o Quadrante da RESERVA para a mesma versão do ativo (chamado pelo quadrante-ha tick, como o usuário do app).
# Diferente do scripts/atualizar.sh: NÃO roda migrações (o banco da reserva é a réplica do ativo; quem migra é o
# `quadrante-ha promover`). Compila ao lado (.next-novo) e só troca no fim: se falhar, a versão anterior continua pronta
# para uma promoção.
#   atualizar-reserva.sh <commit do ativo>
set -euo pipefail
ALVO="${1:?uso: atualizar-reserva.sh <commit>}"
[[ "$ALVO" =~ ^[0-9a-f]{7,40}$ ]] || { echo "commit inválido: $ALVO" >&2; exit 2; }
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$DIR"
unset NODE_ENV # sem isto o npm ci pularia as dependências de build
export QUADRANTE_BUILD_SERVIDOR=1 # sem o lembrete de atualização do Next, que interromperia o build (next.config.ts)

echo "== reserva: atualizando para ${ALVO:0:7} ($(date '+%Y-%m-%d %H:%M:%S')) =="
ANTES="$(git rev-parse HEAD)"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
# o Next reescreve o tsconfig ao compilar em outra pasta; um build interrompido não pode travar o merge
git checkout -q -- tsconfig.json tsconfig.atualizacao.json 2>/dev/null || true
git fetch -q origin "$BRANCH"
git cat-file -e "$ALVO^{commit}" 2>/dev/null || { echo "o commit ${ALVO:0:7} não está no repositório (ainda)"; exit 1; }
git merge -q --ff-only "$ALVO"
if ! git diff --quiet "$ANTES" "$ALVO" -- package-lock.json; then npm ci --no-audit --no-fund; fi
npx prisma generate
rm -rf .next-novo
# temporários de uma promoção da alta disponibilidade (são do root): o build lê a pasta do projeto e pararia neles
rm -f prisma/*.promover-novo*
# duas tentativas: o Next às vezes para na primeira com um aviso e segue na segunda
QUADRANTE_DIST_DIR=.next-novo npm run build || QUADRANTE_DIST_DIR=.next-novo npm run build
git checkout -q -- tsconfig.json tsconfig.atualizacao.json 2>/dev/null || true
[ -s .next-novo/BUILD_ID ] || { echo "o build não gerou a pasta esperada" >&2; exit 1; }
git rev-parse HEAD > .next-novo/QUADRANTE_VERSAO
rm -rf .next-antigo
if [ -d .next ]; then mv .next .next-antigo; fi
mv .next-novo .next
echo "== reserva atualizada: $(git rev-parse --short HEAD) =="

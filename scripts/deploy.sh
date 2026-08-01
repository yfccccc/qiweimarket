#!/usr/bin/env sh
set -eu
npm run lint
npx tsc --noEmit
npm run build
docker compose up -d --build

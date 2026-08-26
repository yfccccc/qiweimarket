ARG MARKETCLAW_BUILD_COMMIT
ARG MARKETCLAW_RELEASE_TAG
ARG SOURCE_DATE_EPOCH=0

FROM node:22.18.0-alpine3.22@sha256:1b2479dd35a99687d6638f5976fd235e26c5b37e8122f786fcd5fe231d63de5b AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npm ci
RUN npx prisma generate

FROM node:22.18.0-alpine3.22@sha256:1b2479dd35a99687d6638f5976fd235e26c5b37e8122f786fcd5fe231d63de5b AS builder
WORKDIR /app
ARG MARKETCLAW_BUILD_COMMIT
ARG MARKETCLAW_RELEASE_TAG
ENV MARKETCLAW_BUILD_COMMIT=${MARKETCLAW_BUILD_COMMIT}
ENV MARKETCLAW_RELEASE_TAG=${MARKETCLAW_RELEASE_TAG}
ENV MARKETCLAW_RELEASE_BUILD_REQUIRED=true
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22.18.0-alpine3.22@sha256:1b2479dd35a99687d6638f5976fd235e26c5b37e8122f786fcd5fe231d63de5b AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=builder --chown=node:node /app/prisma/migrations ./prisma/migrations
COPY --from=builder --chown=node:node /app/scripts/start.js ./scripts/start.js
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
USER node
EXPOSE 3000
CMD ["npm", "run", "start"]

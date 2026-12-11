FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM base AS web
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM base AS api
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY backend/ ./
RUN ./node_modules/.bin/prisma generate && npm run build

FROM base AS production
WORKDIR /app
COPY --from=api --chown=node:node /app ./
COPY --from=web --chown=node:node /build/dist ./web
RUN mkdir uploads && chown node:node uploads
USER node
ENV NODE_ENV=production PORT=3001 UPLOAD_DIR=/app/uploads WEB_ROOT=/app/web
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3001/api/health').then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))"]
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && npm run seed && exec node dist/index.js"]

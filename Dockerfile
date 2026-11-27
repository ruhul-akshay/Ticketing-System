# =============================================================================
#  Multi-stage Dockerfile — Akshay Support Ticketing System v5 (Backend)
#  Targets:
#    - development : runs with nodemon / watch for local dev
#    - production  : lean Alpine image with non-root user & healthcheck
# =============================================================================

# ── Base stage ────────────────────────────────────────────────────────────────
FROM node:20-alpine AS base
WORKDIR /app/server

# Install wget for container healthchecks
RUN apk add --no-cache wget dumb-init

# ── Dependencies stage ────────────────────────────────────────────────────────
FROM base AS deps
COPY server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ── Development target ────────────────────────────────────────────────────────
FROM base AS development
ENV NODE_ENV=development
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN mkdir -p /app/server/uploads /app/logs
EXPOSE 5001
CMD ["dumb-init", "npm", "run", "dev"]

# ── Production target ─────────────────────────────────────────────────────────
FROM base AS production
ENV NODE_ENV=production

# Copy production dependencies
COPY --from=deps /app/server/node_modules ./node_modules

# Copy server source
COPY server/ ./

# Ensure upload and log directories exist with non-root ownership
RUN mkdir -p /app/server/uploads /app/logs && \
    chown -R node:node /app

USER node

EXPOSE 5001 5002 5003 5004

HEALTHCHECK --interval=20s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://localhost:${PORT:-5001}/api/health || exit 1

CMD ["dumb-init", "node", "index.js"]

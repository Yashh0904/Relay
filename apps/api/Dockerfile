# ---------- Stage 1: Build TypeScript -> dist/ ----------
FROM node:26-alpine AS builder
WORKDIR /app

# Install dependencies first for Docker layer caching
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---------- Stage 2: Minimal production runtime ----------
FROM node:26-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Install production-only dependencies (no vitest, supertest, tsx, typescript)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy compiled JS and migrations
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --chown=node:node drizzle ./drizzle

# Run as non-root user
USER node

EXPOSE 5000

CMD ["node", "dist/server.js"]

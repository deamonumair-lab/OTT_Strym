# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
RUN apk add --no-cache openssl ffmpeg wget
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

# Install workspace dependencies for @ott/api and @ott/shared
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
RUN pnpm install --frozen-lockfile --filter @ott/api...

# Build @ott/shared, generate Prisma Client, and build @ott/api
FROM deps AS build
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
RUN pnpm --filter @ott/shared build \
  && pnpm --filter @ott/api db:generate \
  && pnpm --filter @ott/api build

# Runtime image (keeps prisma CLI & tsx for schema push / optional seeding, plus ffmpeg)
FROM build AS runtime
ENV NODE_ENV=production
ENV API_PORT=4000
ENV FFMPEG_PATH=ffmpeg
ENV FFPROBE_PATH=ffprobe

RUN sed -i 's/\r$//' /app/apps/api/docker-entrypoint.sh \
  && chmod +x /app/apps/api/docker-entrypoint.sh \
  && mkdir -p /app/tmp/transcode

EXPOSE 4000
CMD ["/app/apps/api/docker-entrypoint.sh"]

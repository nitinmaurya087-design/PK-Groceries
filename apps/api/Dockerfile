FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.0.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/config/package.json packages/config/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY packages/config packages/config
COPY packages/database packages/database
COPY packages/shared packages/shared
COPY apps/api apps/api

RUN pnpm --filter @pk-groceries/database db:generate \
  && pnpm --filter @pk-groceries/database build \
  && pnpm --filter @pk-groceries/shared build \
  && pnpm --filter @pk-groceries/api build

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]

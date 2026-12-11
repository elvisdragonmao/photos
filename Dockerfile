FROM node:24.15.0-bookworm-slim AS pnpm
WORKDIR /app
ENV CI=true
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM pnpm AS build
RUN pnpm install --frozen-lockfile
COPY astro.config.mjs tsconfig.json ./
COPY src ./src
COPY public ./public
RUN ASTRO_TELEMETRY_DISABLED=1 pnpm build

FROM pnpm AS production-dependencies
RUN pnpm install --frozen-lockfile --prod

FROM node:24.15.0-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4327 PHOTOS_DATA_DIR=/data
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY LICENSE package.json ./
COPY scripts ./scripts
COPY src/lib/catalog.ts ./src/lib/catalog.ts
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4327
HEALTHCHECK --interval=15s --timeout=5s --start-period=3s \
	CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/server/entry.mjs"]

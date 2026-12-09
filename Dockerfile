FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/server/package.json apps/server/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY e2e/package.json e2e/package.json
RUN npm ci
COPY . .
RUN npm run build && find apps/web/dist -name '*.map' -delete

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=4000 WEB_DIST=/app/public
COPY --from=build --chown=node:node /app/apps/server/dist ./server
COPY --from=build --chown=node:node /app/apps/web/dist ./public
USER node
EXPOSE 4000
CMD ["node","server/server.mjs"]

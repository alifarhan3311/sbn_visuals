# API and website in one image. For the API alone, leave CLIENT_DIST empty when you run it.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY . .
# Baked into the browser files at build time. Without VITE_API_URL the site calls /api on its own address.
ARG VITE_SITE_URL=
ARG VITE_API_URL=
ARG VITE_SENTRY_DSN=
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=5000 CLIENT_DIST=/app/client/dist
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/package.json ./server/
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/client/dist ./client/dist
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- "http://127.0.0.1:$PORT/api/health" || exit 1
CMD ["node", "server/dist/src/index.js"]

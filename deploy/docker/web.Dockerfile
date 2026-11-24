# syntax=docker/dockerfile:1
# Web image of the demo environment (I23, ADR-0014): the Next.js standalone server. It renders the public pages
# (catalog, movie) on the server from the API (API_INTERNAL_URL) and serves the client app; Caddy (proxy.Dockerfile)
# terminates HTTPS in front of it and routes /api to the API.
#   docker build -f deploy/docker/web.Dockerfile .
# The build context is the repository root.

FROM node:24-alpine AS build
WORKDIR /web
ENV NEXT_TELEMETRY_DISABLED=1
COPY src/web/package.json src/web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY src/web/ ./
RUN npm run build

FROM node:24-alpine
# Every image of the project carries this label: docker images --filter label=project=filmsearch finds them.
LABEL project=filmsearch
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# The standalone output has the server and only the node_modules it needs; static assets and public/ are copied next
# to it (Next.js does not put them into the standalone folder).
COPY --from=build --chown=node:node /web/.next/standalone ./
COPY --from=build --chown=node:node /web/.next/static ./.next/static
COPY --from=build --chown=node:node /web/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]

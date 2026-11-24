# syntax=docker/dockerfile:1
# Reverse proxy of the demo environment (I23, ADR-0012, ADR-0014): Caddy with the project's Caddyfile. HTTPS (Let's
# Encrypt), security headers, compression; /api, /fake-checkout and the health endpoints go to the API, everything else
# to the Next.js server.
#   docker build -f deploy/docker/proxy.Dockerfile .
# The build context is the repository root.

FROM caddy:2.11-alpine
# Every image of the project carries this label: docker images --filter label=project=filmsearch finds them.
LABEL project=filmsearch
COPY deploy/Caddyfile /etc/caddy/Caddyfile

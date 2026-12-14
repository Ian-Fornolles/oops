# The web app and API. Java itself runs in separate sandbox containers.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY shared shared
COPY server server
COPY client client
RUN npm run build

# Runs the test suite against the host's real Docker; see deploy/setup.sh.
FROM build AS test
COPY --from=docker:28-cli /usr/local/bin/docker /usr/local/bin/docker

FROM build AS production
RUN npm prune --omit=dev

FROM node:24-slim
ENV NODE_ENV=production HOST=0.0.0.0 DATA_DIR=/data
WORKDIR /app
# Only the CLI: the daemon is whichever one DOCKER_HOST or the socket points at.
COPY --from=docker:28-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=production /app/package.json ./
COPY --from=production /app/node_modules node_modules
COPY --from=production /app/server/package.json server/
COPY --from=production /app/server/dist server/dist
COPY --from=production /app/client/dist client/dist
VOLUME /data
EXPOSE 3001
# Plain node rather than npm, so SIGTERM arrives and rooms are saved on shutdown.
CMD ["node", "server/dist/server/src/index.js"]

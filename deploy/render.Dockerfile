# One container for Render's free plan, which cannot start sandbox containers.
# Java runs inside this container as a separate, restricted user.
# See deploy/RENDER.md for what that does and does not protect.
FROM node:24-slim AS build
COPY --from=eclipse-temurin:21-jdk /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk PATH="/opt/java/openjdk/bin:${PATH}"
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY shared shared
COPY server server
COPY client client
# A failing restriction test fails the build, so a broken version never goes live.
RUN REQUIRE_CONTAINER_TESTS=1 npm test && npm run build && npm prune --omit=dev

FROM node:24-slim
COPY --from=eclipse-temurin:21-jdk /opt/java/openjdk /opt/java/openjdk
# Sized for 512 MB of memory and a tenth of a CPU.
ENV JAVA_HOME=/opt/java/openjdk PATH="/opt/java/openjdk/bin:${PATH}" \
    NODE_ENV=production HOST=0.0.0.0 SERVER_PORT=10000 DATA_DIR=/data TRUST_PROXY=1 \
    SANDBOX_RUNNER=container SANDBOX_MEMORY_MB=160 COMPILE_TIMEOUT_MS=90000 RUN_TIMEOUT_MS=180000
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/server/package.json server/
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist
# Rooms are readable by the server only, not by the programs it runs.
RUN mkdir -m 700 /data
EXPOSE 10000
CMD ["node", "--max-old-space-size=160", "server/dist/server/src/index.js"]

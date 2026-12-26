# The game and its rooms in one small image. Build it from the game's folder: docker compose -f server/compose.yaml up -d --build
FROM node:22-alpine AS build
WORKDIR /game/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:22-alpine
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0
WORKDIR /game
COPY index.html ./
COPY src ./src
COPY vendor ./vendor
COPY assets ./assets
COPY server/*.mjs server/package.json ./server/
COPY --from=build /game/server/node_modules ./server/node_modules
# everything belongs to root and the server runs as somebody else, so it cannot change a file even where the disk is not read-only
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--max-old-space-size=256", "server/server.mjs"]

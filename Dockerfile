FROM node:22-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY src ./src

# /data holds the SQLite file. It is a named volume in docker-compose.yml, so the
# container's root filesystem can stay read-only.
RUN mkdir /data && chown node:node /data

# Inside the container the app must listen on all interfaces so the gateway
# container can reach it. The container is only attached to an internal Docker
# network, and the host port is published by the gateway on 127.0.0.1 only.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    ALLOW_NON_LOOPBACK=1 \
    DB_PATH=/data/shop.db \
    PORT=3000

USER node
EXPOSE 3000
CMD ["node", "src/server.js"]

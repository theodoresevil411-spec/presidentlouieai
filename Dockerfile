# Container image for free hosts such as Railway (real Node.js runtime + SQLite file on a volume).
FROM node:24-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production
ENV LOUIE_DATA_DIR=/data

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build

# Remove build-only packages to keep the image small.
RUN npm prune --omit=dev

EXPOSE 8787

CMD ["node", "server/index.js"]

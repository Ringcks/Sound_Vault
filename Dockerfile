FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit
COPY src/ src/
COPY next.config.ts tsconfig.json ./
ARG SV_API_ORIGIN=http://127.0.0.1:5217
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_PROJECT_API_URL=${SV_API_ORIGIN} SOUNDVAULT_STANDALONE=1
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next/standalone/ ./
COPY --from=build --chown=node:node /app/.next/static/ ./.next/static/
ENV HOSTNAME=0.0.0.0 PORT=3000
USER node
CMD ["node", "server.js"]

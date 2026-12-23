# Página web. Vercel no usa este archivo; sirve para correr todo junto con docker compose.
FROM node:22-slim AS construir
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=construir /app/.next/standalone ./
COPY --from=construir /app/.next/static ./.next/static
COPY --from=construir /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]

# --- Build: Vue-App bauen und Typen prüfen ---
FROM node:26-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- Laufzeit: nur Produktionsabhängigkeiten, Server-Code und fertige App ---
FROM node:26-trixie-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY db ./db
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "server/index.ts"]

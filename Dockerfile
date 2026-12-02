FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm install
COPY client client
COPY server server
RUN npm run build -w client && npm test -w server
FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/server ./server
USER node
WORKDIR /app/server
ENV NODE_ENV=production PORT=4000
EXPOSE 4000
CMD ["node","src/index.js"]

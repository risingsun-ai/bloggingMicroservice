FROM node:20-alpine

WORKDIR /app

COPY packages/ ./packages/

COPY notification-service/package*.json ./
RUN npm install --production

COPY notification-service/src ./src

EXPOSE 3003

CMD ["node", "src/index.js"]

FROM node:20-alpine

WORKDIR /app

COPY packages/ ./packages/

COPY analytics-service/package*.json ./
RUN npm install --production

COPY analytics-service/src ./src

EXPOSE 3004

CMD ["node", "src/index.js"]

FROM node:20-alpine

WORKDIR /app

# Copy shared packages
COPY packages/ ./packages/

# Copy service files
COPY article-service/package*.json ./
RUN npm install --production

COPY article-service/src ./src

EXPOSE 3002

CMD ["node", "src/index.js"]

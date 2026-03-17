FROM node:20-alpine

WORKDIR /app

# Copy shared packages
COPY packages/ ./packages/

# Copy service files
COPY identity-service/package*.json ./
RUN npm install --production

COPY identity-service/src ./src

EXPOSE 3001

CMD ["node", "src/index.js"]

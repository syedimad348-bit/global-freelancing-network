FROM node:20-alpine
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ ./
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
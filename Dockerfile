FROM node:22-alpine
WORKDIR /app
COPY . .
ENV NODE_ENV=production CLIENT_DIR=/data PORT=3000
EXPOSE 3000
USER node
CMD ["node", "server.js"]

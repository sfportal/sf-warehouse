FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY certs ./certs
COPY scripts ./scripts
COPY public ./public
ENV PORT=3000 MI_DATA_DIR=/data MI_WEB_FILE=/app/public/index.html
VOLUME /data
EXPOSE 3000
CMD ["node","src/server.js"]

FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY public ./public
EXPOSE 3100
ENV PORT=3100
ENV PORTAL_DATA_FILE=/app/data/portal-data.json
CMD ["node", "server.js"]

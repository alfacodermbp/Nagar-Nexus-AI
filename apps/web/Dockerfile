FROM node:24-slim
WORKDIR /web
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
USER node
CMD ["npm","start"]

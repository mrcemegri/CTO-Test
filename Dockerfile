FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY prisma ./prisma
COPY tsconfig.json ./
COPY jest.config.ts ./
COPY jest.setup.ts ./
COPY src ./src

RUN npm run build && npm prune --omit=dev

EXPOSE 3000

CMD ["npm", "run", "start"]

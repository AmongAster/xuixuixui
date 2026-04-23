FROM node:22-alpine

WORKDIR /app

COPY package.json .

RUN npm install

COPY . .

RUN apk add --no-cache ffmpeg

CMD ["npm", "start"]
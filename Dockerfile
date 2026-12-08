FROM node:22-bookworm-slim

WORKDIR /app

RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

COPY --chown=node:node . .

ENV NEXT_TELEMETRY_DISABLED=1

# The app validates DATABASE_URL while importing the database module during build.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build npm run build

ENV NODE_ENV=production

EXPOSE 3000

CMD ["npm", "run", "start"]

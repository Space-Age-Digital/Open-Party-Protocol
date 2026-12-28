FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json build.mjs ./
COPY packages packages
RUN npm ci && npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages packages
USER node
EXPOSE 7000
CMD ["node", "packages/server/dist/cli.js"]

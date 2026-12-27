FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# The cache keeps downloaded packages if the build has to be run again.
RUN --mount=type=cache,target=/root/.npm npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
# Compile, then keep only the packages needed to run.
RUN npm run build && npm prune --omit=dev

FROM node:26-slim
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]

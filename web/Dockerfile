FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# The cache keeps downloaded packages if the build has to be run again.
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run build

FROM nginx:1-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/web/browser /usr/share/nginx/html

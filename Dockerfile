FROM node:22.17.0-alpine AS build

RUN corepack enable && corepack prepare pnpm@10.12.4 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG VITE_FICANT_API_BASE
ARG VITE_FICANT_SHELL_ORIGIN
ARG VITE_BASE_PATH=/
RUN test -n "$VITE_FICANT_API_BASE" && test -n "$VITE_FICANT_SHELL_ORIGIN" && pnpm build

FROM nginx:1.27.5-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

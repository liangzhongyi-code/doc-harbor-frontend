FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . ./
RUN npm run build

FROM nginx:1.28-alpine
COPY deploy/nginx.conf /etc/nginx/templates/default.conf.template
COPY deploy/nginx-allowlist.conf /etc/nginx/harbor-allowlist.conf
ENV BACKEND_UPSTREAM=http://host.docker.internal:8088
ENV MAX_REQUEST_BODY_SIZE=65m
ENV APIFLOW_FRAME_SOURCES=
ENV NGINX_ENVSUBST_FILTER=^(APIFLOW_FRAME_SOURCES|MAX_REQUEST_BODY_SIZE|BACKEND_UPSTREAM)$
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

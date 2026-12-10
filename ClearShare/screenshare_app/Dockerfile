FROM node:22-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
ENV BIND_HOST=0.0.0.0 PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server.js"]

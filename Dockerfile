# 原色 GIF 工坊 —— 生产镜像
# 两段式：第一阶段装依赖并构建前端，第二阶段只带 dist/ 与 Node 服务，镜像更小。

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# 不写死 PORT：Railway / Render / Cloud Run / Heroku 会在运行时注入自己的端口，
# 这里的 ENV 只会盖掉它们。没注入时服务端自己回落到 3000。

# 服务端零依赖，只需 dist 与入口文件
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/package.json ./package.json

# 用非 root 用户跑，容器内不保留构建工具链
USER node
# EXPOSE 只是给人和 docker 的说明，不影响实际监听端口（见上面的 PORT）
EXPOSE 3000

# healthcheck 读运行时 PORT，没注入时回落到 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD \
  node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]

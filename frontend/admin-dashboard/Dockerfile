FROM node:22.14-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY customer-dashboard/package.json ./customer-dashboard/
COPY admin-dashboard/package.json ./admin-dashboard/
RUN npm ci

FROM node:22.14-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY shared ./shared
COPY admin-dashboard ./admin-dashboard
RUN npm run build --workspace=admin-dashboard

FROM node:22.14-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S nodejs && adduser -S nextjs -G nodejs

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/admin-dashboard/package.json ./admin-dashboard/
COPY --from=builder /app/admin-dashboard/.next ./admin-dashboard/.next

USER nextjs
EXPOSE 3001

CMD ["npm", "run", "start", "--workspace=admin-dashboard"]

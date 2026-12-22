# SmartStock app image: built React frontend + Express backend in one container.
# The backend serves vite-app/dist itself and the frontend calls relative /api paths,
# so they must ship together behind one origin (see backend/app.js).

# --- Stage 1: build the frontend ---
FROM node:22-bookworm-slim AS frontend
WORKDIR /build/vite-app
COPY vite-app/package.json vite-app/package-lock.json ./
RUN npm ci
COPY vite-app/ ./
RUN npm run build

# --- Stage 2: backend production dependencies ---
# bookworm (glibc) so better-sqlite3 can use its prebuilt binary; the build tools are
# only a fallback if no prebuild matches this Node/platform combination.
FROM node:22-bookworm-slim AS backend-deps
WORKDIR /build/backend
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

# --- Stage 3: runtime ---
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    DB_PATH=/data/smartstock.db
WORKDIR /app

# Preserve the repo-relative layout the code assumes:
#   backend/app.js        -> ../vite-app/dist
#   backend/db/seed.js    -> ../../vite-app/src/data.js
#                         -> ../../ai_training/smartstock_historical_data.csv
COPY backend/ ./backend/
COPY --from=backend-deps /build/backend/node_modules ./backend/node_modules
COPY --from=frontend /build/vite-app/dist ./vite-app/dist
COPY vite-app/src/data.js ./vite-app/src/data.js
COPY ai_training/smartstock_historical_data.csv ./ai_training/smartstock_historical_data.csv
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# /data holds the SQLite database on a named volume. Creating it here, owned by the
# non-root `node` user, makes Docker initialise a fresh volume with that ownership.
RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /data \
 && chown -R node:node /app /data
USER node

EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=5s --start-period=40s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]

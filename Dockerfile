# AquaTrack: the API and the web app in one server. Build and run:
#   docker build -t aquatrack .
#   docker run -p 4000:4000 --env-file backend/.env.production aquatrack
# Then open http://localhost:4000. /api/* is the API; every other path is the web app.
# Settings are environment variables; see backend/README.md, "Deploying".

# 1. Build the web app for Node (see backend/scripts/build-web.mjs).
FROM node:24-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force
COPY . .
RUN npm run build:web

# 2. The server: runtime dependencies, the API source, and the built web app.
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

# Runtime dependencies only, pinned by the lockfile.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# The API, plus the few shared files it imports from the web app (roles, constants, types).
COPY backend/src ./backend/src
COPY src/lib/constants.ts src/lib/roles.ts ./src/lib/
COPY src/services/types.ts ./src/services/

# The web app, served by the API server (backend/src/web.ts).
COPY --from=web /app/.output ./.output

USER node
EXPOSE 4000

# /api/health answers 200 only when MySQL does too.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "backend/src/index.ts"]

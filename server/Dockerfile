# Node.js LTS Debian-based image for compatibility with Prisma query engines
FROM node:20-bookworm-slim

WORKDIR /app

# Install openssl and ca-certificates required by Prisma engine
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Copy package dependencies and Prisma schema
COPY package.json package-lock.json ./
COPY prisma ./prisma

# Install all dependencies (including devDependencies required for Prisma client generation)
RUN npm ci

# Generate Prisma Client for the current Linux architecture
RUN npx prisma generate

# Copy application source code and entrypoint
COPY src ./src
COPY docker-entrypoint.sh ./docker-entrypoint.sh

# Strip CRLF line endings from entrypoint and make executable
RUN sed -i 's/\r$//' ./docker-entrypoint.sh && chmod +x ./docker-entrypoint.sh

# Set ownership to unprivileged node user
RUN chown -R node:node /app

USER node

EXPOSE 5000

# Built-in health check using Node native fetch targeting /api/health
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node --input-type=module -e "fetch('http://localhost:5000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "src/server.js"]

# Dockerfile
# Build CATA for GCP Cloud Run

FROM node:22-slim

# Install system dependencies for wbot (Chromium is heavy, so we use headless mode)
RUN apt-get update && apt-get install -y \
    wget \
    ca-certificates \
    fonts-liberation \
    libnss3 \
    libxss1 \
    xdg-utils \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install dependencies
RUN npm ci --production

# Copy application code
COPY cata-app.js .
COPY cata-system-prompt.md .

# Copy Firebase credentials (will be injected at runtime via environment variable)
# NOTE: Do NOT commit firebase-credentials.json to GitHub
# Instead, pass via Cloud Run secret or environment variable

# Expose port (Cloud Run uses 8080 by default)
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:8080/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start application
CMD ["node", "cata-app.js"]

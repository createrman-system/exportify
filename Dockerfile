FROM node:18.18-alpine

# Install system dependencies
RUN apk add --no-cache python3 py3-pip ffmpeg curl

# Install Python packages
RUN pip3 install yt-dlp mutagen requests --break-system-packages

# Set working directory
WORKDIR /app

# Copy project files
COPY package.json yarn.lock ./
COPY . .

# Install Node dependencies
RUN yarn install --frozen-lockfile

# Build React app
RUN yarn build

# Expose ports
EXPOSE 3000 3001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:3001/health || exit 1

# Start both frontend and backend
CMD ["yarn", "dev"]

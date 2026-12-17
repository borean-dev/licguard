FROM oven/bun:1.3.13-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src

LABEL org.opencontainers.image.source="https://github.com/borean-dev/licguard"
LABEL org.opencontainers.image.licenses="MIT"
LABEL io.modelcontextprotocol.server.name="io.github.borean-dev/licguard"

ENTRYPOINT ["bun", "run", "/app/src/cli.ts", "mcp"]

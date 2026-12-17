# LicGuard

**Trace transitive copyleft dependencies, enforce SPDX license policies in CI, and export schema-valid CycloneDX 1.5 & SPDX 2.3 SBOMs.**

- Instant lockfile scanner & SBOM exporter: **https://licguard.borean.dev**
- Zero runtime dependencies. Supports `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, `Cargo.lock`, and `requirements.txt`. Includes **CLI**, **MCP stdio server** (`licguard mcp`), and **GitHub Action**.

## Quick Start

### Run with Bun
```bash
bunx github:borean-dev/licguard scan package-lock.json --policy commercial-strict
bunx github:borean-dev/licguard sbom package-lock.json --format cyclonedx -o bom.cdx.json
bunx github:borean-dev/licguard sbom package-lock.json --format spdx -o bom.spdx.json
```

### Standalone Linux x64 Binary
Download `licguard-linux-x64` from [Releases](https://github.com/borean-dev/licguard/releases/latest).

### GitHub Action
```yaml
- name: Enforce SPDX license policy
  uses: borean-dev/licguard@v1
  with:
    lockfile: package-lock.json
    policy: commercial-strict
```

### MCP Server (Claude / Cursor / Agents)
```json
{
  "mcpServers": {
    "licguard": {
      "command": "bunx",
      "args": ["github:borean-dev/licguard", "mcp"]
    }
  }
}
```

## Team Policies & Audit History
Centralize organization-wide license allowlists, time-bound approvals, and audit trails at **https://licguard.borean.dev** (`support@borean.dev`).

## License
MIT — Copyright (c) 2026 [Borea](https://borean.dev).

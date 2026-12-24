# MCP Tool JSON Schema Builder & Client Config Linter (2026–2027)

Free, 100% browser-local Model Context Protocol (MCP) developer utility for **Claude Code, Cursor, Claude Desktop, and FastMCP**.

**Live Tool:** https://wei1212wei.github.io/mcp-schema-builder/

## Features

- **Visual MCP Tool `inputSchema` Builder**: Define typed parameters (`string`, `number`, `integer`, `boolean`, `array`, `enum`, `required`) and export strict JSON Schema (`additionalProperties: false`).
- **Instant Code Stubs**: Auto-generates TypeScript `@modelcontextprotocol/sdk` (`zod`) and Python `FastMCP` (`@mcp.tool()`) handlers.
- **Local `mcp.json` / `claude_desktop_config.json` Linter**: Catches broken JSON, missing `mcpServers`, Windows bare `npx`/`uvx` spawning failures, relative `args` paths, and accidentally hardcoded API keys/tokens in `env` — 100% locally in your browser.

## Run Tests

```bash
node --test mcp.test.mjs
```

## License

MIT

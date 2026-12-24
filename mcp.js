// MCP Tool JSON Schema Builder, TS/Python Stub Emitter & Client Config Linter (2026–2027)
// Pure, deterministic, 100% browser-local (MIT).

export const PARAM_TYPES = ['string', 'number', 'integer', 'boolean', 'array'];

const SECRET_PATTERNS = [
  { label: 'OpenAI / Anthropic API key', re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}\b/ },
  { label: 'GitHub PAT', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { label: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'Bearer / JWT token', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./ }
];

function cleanIdent(name, fallback = 'my_tool') {
  const s = String(name || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return s || fallback;
}

export function buildMcpToolDefinition({
  toolName = 'search_docs',
  description = 'Search local project documentation by keyword and optional tag filter.',
  strictAdditionalProperties = true,
  params = []
} = {}) {
  const name = cleanIdent(toolName, 'unnamed_tool');
  const properties = {};
  const required = [];

  for (const p of params) {
    const pName = cleanIdent(p?.name, '');
    if (!pName) continue;
    const type = PARAM_TYPES.includes(p?.type) ? p.type : 'string';
    const prop = { type };
    if (p?.description && String(p.description).trim()) {
      prop.description = String(p.description).trim();
    }
    if (type === 'array') {
      prop.items = { type: 'string' };
    }
    if (type === 'string' && p?.enumValues && String(p.enumValues).trim()) {
      const vals = String(p.enumValues).split(',').map((v) => v.trim()).filter(Boolean);
      if (vals.length) prop.enum = vals;
    }
    properties[pName] = prop;
    if (p?.required) required.push(pName);
  }

  const inputSchema = {
    type: 'object',
    properties,
    ...(required.length ? { required } : {}),
    ...(strictAdditionalProperties ? { additionalProperties: false } : {})
  };

  return {
    name,
    description: String(description || '').trim() || 'Tool description',
    inputSchema
  };
}

export function generateTypeScriptZodStub(toolDef) {
  const props = toolDef.inputSchema?.properties || {};
  const req = new Set(toolDef.inputSchema?.required || []);
  const lines = Object.entries(props).map(([k, spec]) => {
    let zodType = 'z.string()';
    if (spec.enum && spec.enum.length) {
      zodType = `z.enum([${spec.enum.map((v) => JSON.stringify(v)).join(', ')}])`;
    } else if (spec.type === 'number') {
      zodType = 'z.number()';
    } else if (spec.type === 'integer') {
      zodType = 'z.number().int()';
    } else if (spec.type === 'boolean') {
      zodType = 'z.boolean()';
    } else if (spec.type === 'array') {
      zodType = 'z.array(z.string())';
    }
    if (!req.has(k)) zodType += '.optional()';
    if (spec.description) zodType += `.describe(${JSON.stringify(spec.description)})`;
    return `    ${k}: ${zodType},`;
  });

  return [
    `import { z } from "zod";`,
    ``,
    `server.tool(`,
    `  ${JSON.stringify(toolDef.name)},`,
    `  ${JSON.stringify(toolDef.description)},`,
    `  {`,
    ...lines,
    `  },`,
    `  async (args) => {`,
    `    // TODO: implement ${toolDef.name}`,
    `    return { content: [{ type: "text", text: JSON.stringify(args) }] };`,
    `  }`,
    `);`
  ].join('\n');
}

export function generatePythonFastMcpStub(toolDef) {
  const props = toolDef.inputSchema?.properties || {};
  const req = new Set(toolDef.inputSchema?.required || []);
  const pyTypeMap = {
    string: 'str',
    number: 'float',
    integer: 'int',
    boolean: 'bool',
    array: 'list[str]'
  };
  const fnName = toolDef.name.replace(/-/g, '_');
  const reqArgs = [];
  const optArgs = [];
  for (const [k, spec] of Object.entries(props)) {
    const t = pyTypeMap[spec.type] || 'str';
    if (req.has(k)) reqArgs.push(`${k}: ${t}`);
    else optArgs.push(`${k}: ${t} | None = None`);
  }
  const sig = [...reqArgs, ...optArgs].join(', ');
  return [
    `from mcp.server.fastmcp import FastMCP`,
    ``,
    `mcp = FastMCP("my-server")`,
    ``,
    `@mcp.tool()`,
    `def ${fnName}(${sig}) -> str:`,
    `    """${toolDef.description}"""`,
    `    return "ok"`
  ].join('\n');
}

/**
 * Lint a pasted `claude_desktop_config.json` / `.cursor/mcp.json` configuration locally.
 */
export function lintMcpClientConfig(rawJson, { targetOs = 'windows' } = {}) {
  const issues = [];
  let parsed;
  try {
    parsed = JSON.parse(String(rawJson || ''));
  } catch (err) {
    return {
      validJson: false,
      serverCount: 0,
      issues: [{ severity: 'error', server: '(root)', message: `Invalid JSON syntax: ${err.message}` }]
    };
  }

  const servers = parsed?.mcpServers;
  if (!servers || typeof servers !== 'object' || Array.isArray(servers)) {
    return {
      validJson: true,
      serverCount: 0,
      issues: [{ severity: 'error', server: '(root)', message: 'Missing top-level "mcpServers" object.' }]
    };
  }

  const entries = Object.entries(servers);
  if (entries.length === 0) {
    issues.push({ severity: 'warn', server: '(root)', message: '"mcpServers" is empty — add at least one server entry.' });
  }

  for (const [srvName, cfg] of entries) {
    if (!cfg || typeof cfg !== 'object') {
      issues.push({ severity: 'error', server: srvName, message: 'Server entry must be an object.' });
      continue;
    }

    const hasCmd = typeof cfg.command === 'string' && cfg.command.trim().length > 0;
    const hasUrl = typeof cfg.url === 'string' && cfg.url.trim().length > 0;
    if (!hasCmd && !hasUrl) {
      issues.push({ severity: 'error', server: srvName, message: 'Must specify either "command" (stdio) or "url" (HTTP/SSE).' });
    }

    if (hasCmd) {
      const cmdLower = cfg.command.trim().toLowerCase();
      if (targetOs === 'windows' && (cmdLower === 'npx' || cmdLower === 'uvx')) {
        issues.push({
          severity: 'warn',
          server: srvName,
          message: `Windows stdio quirk: bare "${cfg.command}" often fails to spawn in Claude Desktop/Cursor on Windows. Prefer command: "cmd", args: ["/c", "${cfg.command}", ...].`
        });
      }
      if (Array.isArray(cfg.args)) {
        for (const a of cfg.args) {
          if (typeof a === 'string' && (a.startsWith('./') || a.startsWith('../') || a.startsWith('.\\'))) {
            issues.push({
              severity: 'warn',
              server: srvName,
              message: `Relative path "${a}" in args breaks when the MCP host spawns from a different working directory. Use an absolute path.`
            });
          }
        }
      } else if (cfg.args !== undefined) {
        issues.push({ severity: 'error', server: srvName, message: '"args" must be an array of strings.' });
      }
    }

    if (cfg.env && typeof cfg.env === 'object') {
      for (const [envKey, envVal] of Object.entries(cfg.env)) {
        const valStr = String(envVal ?? '');
        for (const pat of SECRET_PATTERNS) {
          if (pat.re.test(valStr)) {
            issues.push({
              severity: 'error',
              server: srvName,
              message: `Possible hardcoded ${pat.label} detected in env.${envKey}. Never commit real secrets to shared .cursor/mcp.json files.`
            });
          }
        }
      }
    }
  }

  return { validJson: true, serverCount: entries.length, issues };
}

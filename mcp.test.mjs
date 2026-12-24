import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMcpToolDefinition,
  generateTypeScriptZodStub,
  generatePythonFastMcpStub,
  lintMcpClientConfig
} from './mcp.js';

test('buildMcpToolDefinition outputs strict JSON Schema and valid TS Zod + Python FastMCP stubs', () => {
  const def = buildMcpToolDefinition({
    toolName: 'fetch-invoice',
    description: 'Fetch invoice summary by ID',
    strictAdditionalProperties: true,
    params: [
      { name: 'invoice_id', type: 'string', required: true, description: 'Unique invoice ID' },
      { name: 'format', type: 'string', required: false, enumValues: 'json, pdf, csv', description: 'Output format' },
      { name: 'limit', type: 'integer', required: false, description: 'Max rows' }
    ]
  });

  assert.equal(def.name, 'fetch-invoice');
  assert.equal(def.inputSchema.additionalProperties, false);
  assert.deepEqual(def.inputSchema.required, ['invoice_id']);
  assert.deepEqual(def.inputSchema.properties.format.enum, ['json', 'pdf', 'csv']);

  const ts = generateTypeScriptZodStub(def);
  assert.ok(ts.includes('z.enum(["json", "pdf", "csv"]).optional()'));
  assert.ok(ts.includes('limit: z.number().int().optional()'));

  const py = generatePythonFastMcpStub(def);
  assert.ok(py.includes('def fetch_invoice(invoice_id: str, format: str | None = None, limit: int | None = None) -> str:'));
});

test('lintMcpClientConfig catches Windows bare npx, relative paths, and hardcoded secrets in env', () => {
  const badConfig = JSON.stringify({
    mcpServers: {
      github: {
        command: 'npx',
        args: ['-y', './local-server.js'],
        env: { GITHUB_TOKEN: 'ghp_1234567890abcdefghij123456' }
      }
    }
  });

  const res = lintMcpClientConfig(badConfig, { targetOs: 'windows' });
  assert.equal(res.validJson, true);
  assert.equal(res.serverCount, 1);
  assert.ok(res.issues.some((i) => i.message.includes('cmd')));
  assert.ok(res.issues.some((i) => i.message.includes('Relative path')));
  assert.ok(res.issues.some((i) => i.severity === 'error' && i.message.includes('GitHub PAT')));
});

test('lintMcpClientConfig passes a clean Windows cmd /c npx config with zero issues', () => {
  const good = JSON.stringify({
    mcpServers: {
      filesystem: {
        command: 'cmd',
        args: ['/c', 'npx', '-y', '@modelcontextprotocol/server-filesystem', 'C:\\workspace']
      }
    }
  });
  const res = lintMcpClientConfig(good, { targetOs: 'windows' });
  assert.equal(res.validJson, true);
  assert.equal(res.issues.length, 0);
});

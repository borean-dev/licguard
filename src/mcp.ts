import { createInterface } from 'node:readline';
import { files } from './engine/locks';
import { scan } from './engine/scan';
import { disclaimer, explain, policy, presets } from './engine/spdx';

const rules = {
  oneOf: [
    { type: 'string', enum: presets },
    {
      type: 'object',
      required: ['preset'],
      properties: {
        preset: { type: 'string', enum: presets },
        allow: { type: 'array', items: { type: 'string' } },
        deny: { type: 'array', items: { type: 'string' } },
        exceptions: { type: 'array', items: { type: 'object' } },
      },
    },
  ],
};
const tools = [
  {
    name: 'scan_lockfile_licenses',
    description: 'Check lockfile contents (not a filesystem path) and trace policy violations.',
    inputSchema: {
      type: 'object',
      required: ['filename', 'content'],
      properties: {
        filename: { type: 'string', enum: files },
        content: { type: 'string' },
        metadata: { type: 'object', additionalProperties: { type: 'string' } },
        policy: rules,
      },
    },
  },
  {
    name: 'explain_spdx_license',
    description: 'Explain an SPDX expression branch by branch against a license policy.',
    inputSchema: {
      type: 'object',
      required: ['expression'],
      properties: { expression: { type: 'string' }, policy: rules },
    },
  },
];
function respond(line: string) {
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } };
  }
  const base = { jsonrpc: '2.0', id: req?.id ?? null };
  const error = (code: number, message: string) => ({ ...base, error: { code, message } });
  if (
    req?.jsonrpc !== '2.0' ||
    typeof req.method !== 'string' ||
    (!['string', 'number'].includes(typeof req.id) && req.id != null)
  )
    return error(-32600, 'Invalid request');
  if (req.id === undefined) return;
  const params = req.params;
  let result;
  switch (req.method) {
    case 'initialize': {
      const version = params?.protocolVersion;
      result = {
        protocolVersion: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'].includes(version)
          ? version
          : '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'licguard', version: '1.0.0' },
      };
      break;
    }
    case 'ping':
      result = {};
      break;
    case 'tools/list':
      result = { tools };
      break;
    case 'tools/call': {
      const a = params?.arguments;
      if (!a || !tools.some((t) => t.name === params.name))
        return error(-32602, 'Unknown tool or missing arguments');
      try {
        const check = params.name === tools[0].name;
        if (!check && typeof a.expression !== 'string') return error(-32602, 'Expected expression');
        const output = check
          ? scan(a.filename, a.content, a.policy, a.metadata)
          : { ...explain(a.expression, policy(a.policy)), disclaimer };
        result = { content: [{ type: 'text', text: JSON.stringify(output) }] };
      } catch (e) {
        result = {
          isError: true,
          content: [{ type: 'text', text: e instanceof Error ? e.message : 'Invalid arguments' }],
        };
      }
      break;
    }
    default:
      return error(-32601, 'Method not found');
  }
  return { ...base, result };
}
export async function mcp() {
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const reply = respond(line);
    if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
  }
}

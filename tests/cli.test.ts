import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sample } from '../src/web/sample';

const cli = [process.execPath, 'src/cli.ts'];
test('CLI gates only on scan, writes both formats and PR summaries', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'licguard-'));
  try {
    const file = join(temp, 'package-lock.json'),
      output = join(temp, 'out.json');
    await Bun.write(file, sample);
    const run = (...args: string[]) => Bun.spawnSync([...cli, ...args]);
    const gate = run('scan', file, '--format', 'annotations', '--summary', output);
    expect(gate.exitCode).toBe(1);
    expect(gate.stdout.toString()).toContain('::error file=package-lock.json');
    expect(await Bun.file(output).text()).toContain('2 violations');
    for (const format of ['cyclonedx', 'spdx']) {
      expect(run('sbom', file, '--format', format, '-o', output).exitCode).toBe(0);
      expect(await Bun.file(output).json()).toMatchObject(
        format === 'spdx' ? { spdxVersion: 'SPDX-2.3' } : { specVersion: '1.5' },
      );
    }
    await Bun.write(file, sample.replace('SSPL-1.0', 'ISC').replace('AGPL-3.0-only', 'GPL-3.0-only'));
    expect(run('scan', file, '--policy', 'saas-no-agpl').exitCode).toBe(0);
    expect(run('scan', file, '--policy', 'invalid').exitCode).toBe(2);
  } finally {
    rmSync(temp, { recursive: true });
  }
});
test('MCP stdio negotiation, notifications, tools and error framing', () => {
  const messages = [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    {
      id: 3,
      method: 'tools/call',
      params: {
        name: 'scan_lockfile_licenses',
        arguments: { filename: 'package-lock.json', content: sample },
      },
    },
    {
      id: 4,
      method: 'tools/call',
      params: { name: 'explain_spdx_license', arguments: { expression: 'MIT OR SSPL-1.0' } },
    },
    { id: 5, method: 'missing' },
  ];
  const proc = Bun.spawnSync([...cli, 'mcp'], {
    stdin: Buffer.from(
      messages.map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n') + '\n{\n',
    ),
  });
  expect(proc.exitCode).toBe(0);
  const replies = proc.stdout
    .toString()
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  expect(replies.map((r) => r.id)).toEqual([1, 2, 3, 4, 5, null]);
  expect(replies[0].result.protocolVersion).toBe('2025-06-18');
  expect(replies[1].result.tools).toHaveLength(2);
  expect(JSON.parse(replies[2].result.content[0].text).violations).toHaveLength(2);
  expect(JSON.parse(replies[3].result.content[0].text).allowed).toBe(true);
  expect(replies[4].error.code).toBe(-32601);
  expect(replies[5].error.code).toBe(-32700);
});

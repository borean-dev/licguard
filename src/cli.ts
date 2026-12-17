#!/usr/bin/env bun
import { basename } from 'node:path';
import { scan, type Report } from './engine/scan';
import { render, sbom } from './engine/export';
import { mcp } from './mcp';

const usage = `licguard scan <lockfile> [--policy preset|file.json] [--format text|markdown|json|sarif|annotations] [--metadata file.json] [--project name]
licguard sbom <lockfile> --format cyclonedx|spdx [-o sbom.json] [--metadata file.json]
licguard mcp`;
async function main([cmd, path, ...args]: string[]) {
  if (cmd === '--help') {
    console.log(usage);
    return 0;
  }
  if (cmd === 'mcp') {
    await mcp();
    return 0;
  }
  if (!path || !['scan', 'sbom'].includes(cmd)) throw Error(usage);
  const opts = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) {
    if (
      !['--policy', '--format', '--metadata', '-o', '--project', '--summary'].includes(args[i]) ||
      !args[i + 1] ||
      opts.has(args[i])
    )
      throw Error(usage);
    opts.set(args[i], args[i + 1]);
  }
  const filename = basename(path),
    file = Bun.file(path);
  if (file.size > 5_000_000) throw Error('File exceeds 5 MB');
  const content = await file.text(),
    meta = opts.get('--metadata'),
    preset = opts.get('--policy');
  const metadata = meta ? await Bun.file(meta).json() : undefined;
  const format = opts.get('--format') ?? 'text',
    project = opts.get('--project');
  let report: Report;
  if (project) {
    const { LICGUARD_URL, LICGUARD_API_KEY } = process.env;
    if (!LICGUARD_URL || !LICGUARD_API_KEY || preset || cmd !== 'scan')
      throw Error('Workspace scans require LICGUARD_URL and LICGUARD_API_KEY and use the saved policy');
    const url = new URL('/api/gate', LICGUARD_URL);
    if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname))
      throw Error('Use HTTPS');
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LICGUARD_API_KEY}` },
      body: JSON.stringify({ filename, content, metadata, project }),
    });
    if (!response.ok) throw Error(`Workspace gate failed: ${response.status}`);
    report = (await response.json()) as Report;
  } else
    report = scan(
      filename,
      content,
      preset?.endsWith('.json') ? await Bun.file(preset).json() : preset,
      metadata,
    );
  const result =
    cmd === 'scan' ? render(report, format) : JSON.stringify(await sbom(report, format), null, 2);
  const out = opts.get('-o'),
    summary = opts.get('--summary');
  if (summary) await Bun.write(summary, render(report, 'markdown') + '\n');
  if (out) await Bun.write(out, result + '\n');
  else console.log(result);
  return cmd === 'scan' && report.violations.length ? 1 : 0;
}
try {
  process.exitCode = await main(Bun.argv.slice(2));
} catch (e) {
  console.error(e instanceof Error ? e.message : 'Command failed');
  process.exitCode = 2;
}

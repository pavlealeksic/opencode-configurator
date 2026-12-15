import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Terminal } = require('@xterm/headless');

const root = process.cwd();
const DOWN = '\x1b[B';

function nav(count, start, step = 160) {
  return Array.from({ length: count }, (_, index) => ({ t: start + index * step, data: DOWN }));
}

function runScripted({ cols, rows, keys, killAfter }) {
  return new Promise((resolve) => {
    const inner = `stty rows ${rows} cols ${cols}; exec timeout -s KILL ${killAfter} node dist/index.js`;
    const command = `cat | timeout -s KILL ${killAfter + 6} script -q /dev/null sh -c ${JSON.stringify(inner)}`;
    const child = spawn('sh', ['-c', command], {
      cwd: root,
      env: { ...process.env, TERM: 'xterm-256color' },
    });
    const chunks = [];
    const decoder = new StringDecoder('utf8');
    const started = Date.now();
    child.stdout.on('data', (chunk) => {
      const data = decoder.write(chunk);
      if (data) chunks.push({ t: (Date.now() - started) / 1000, data });
    });
    child.stderr.on('data', () => undefined);
    child.stdin.on('error', () => undefined);
    for (const key of keys) {
      setTimeout(() => {
        try {
          child.stdin.write(key.data);
        } catch {
          // Process already gone.
        }
      }, key.t);
    }
    child.on('close', () => resolve(chunks));
    setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Already exited.
      }
    }, (killAfter + 4) * 1000);
  });
}

function escapeXml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function captureScreen({ name, cols, rows, keys, killAfter }) {
  const chunks = await runScripted({ cols, rows, keys, killAfter });
  const raw = chunks.map((chunk) => chunk.data).join('');
  const term = new Terminal({ cols, rows, allowProposedApi: true, scrollback: 0 });
  await new Promise((resolve) => term.write(raw, resolve));
  const lines = [];
  for (let index = 0; index < rows; index += 1) {
    const line = term.buffer.active.getLine(index);
    lines.push(line ? line.translateToString(true).replace(/\s+$/, '') : '');
  }
  term.dispose();
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const charWidth = 8.5;
  const lineHeight = 18;
  const contentWidth = Math.max(cols, ...lines.map((line) => line.length));
  const width = Math.round(contentWidth * charWidth + 32);
  const height = lines.length * lineHeight + 32;
  const body = lines
    .map((line, index) => {
      const color = line.includes('OpenCode Configurator') ? '#7dd3fc' : '#d7dce5';
      return `<text x="16" y="${25 + index * lineHeight}" fill="${color}" xml:space="preserve">${escapeXml(line)}</text>`;
    })
    .join('\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="OpenCode Configurator: ${name}">
  <rect width="100%" height="100%" rx="10" fill="#0b1020"/>
  <g font-family="'SFMono-Regular', Menlo, Consolas, 'DejaVu Sans Mono', monospace" font-size="14">
${body}
  </g>
</svg>
`;
  const dir = path.join(root, 'docs', 'screenshots');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${name}.svg`), svg);
  console.log(`wrote docs/screenshots/${name}.svg (${lines.length} lines)`);
}

async function recordDemo() {
  const cols = 110;
  const rows = 32;
  const keys = [
    ...nav(1, 2500, 0), // Providers
    { t: 3300, data: DOWN }, // Models
    { t: 3900, data: DOWN }, // Agents
    { t: 4500, data: DOWN }, // Subagents
    { t: 5100, data: DOWN }, // MCP
    { t: 5700, data: '\t' }, // focus content
    { t: 6300, data: '\x1b' }, // focus back (no overlay; harmless)
  ];
  const chunks = await runScripted({ cols, rows, keys, killAfter: 9 });
  const header = JSON.stringify({
    version: 2,
    width: cols,
    height: rows,
    title: 'OpenCode Configurator',
    command: 'opencode-configurator',
  });
  const lines = [header, ...chunks.map((chunk) => JSON.stringify([Number(chunk.t.toFixed(3)), 'o', chunk.data]))];
  writeFileSync(path.join(root, 'docs', 'demo.cast'), lines.join('\n') + '\n');
  console.log('wrote docs/demo.cast');
}

const scenes = [
  { name: 'dashboard', cols: 110, rows: 32, killAfter: 4.5, keys: [] },
  { name: 'subagents', cols: 110, rows: 32, killAfter: 5.5, keys: [...nav(4, 2500), { t: 3350, data: '\t' }] },
  { name: 'usage', cols: 118, rows: 34, killAfter: 6.5, keys: [...nav(15, 2500), { t: 5150, data: '\t' }] },
  {
    name: 'wizard',
    cols: 110,
    rows: 32,
    killAfter: 5.8,
    keys: [
      { t: 2500, data: '\t' },
      { t: 2950, data: 'w' },
      { t: 3600, data: '\x1b[C' },
    ],
  },
];

for (const scene of scenes) {
  await captureScreen(scene);
}
await recordDemo();

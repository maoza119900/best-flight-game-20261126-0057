// Screenshot runner for Valley Runway (dev only, not part of the entry).
// Serves game/ on a local port, then captures each view in shots.json
// with headless Chrome: `node shots.mjs`. Every shot is a real render of
// the game's own code, staged by the game's `?shot=` parameter.
//
// Usage: node shots.mjs [--chrome /path/to/chrome] [--port 8091]
import { spawn, execFile } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const chromeIndex = args.indexOf('--chrome');
const chrome =
  chromeIndex === -1
    ? process.env.CHROME ??
      '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
    : args[chromeIndex + 1];
const portIndex = args.indexOf('--port');
const port = portIndex === -1 ? 8091 : Number(args[portIndex + 1]);

const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

function waitForServer(url, tries = 60) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const tick = () => {
      fetch(url)
        .then((r) => (r.ok ? resolve() : retry()))
        .catch(() => retry());
    };
    const retry = () => {
      n += 1;
      if (n >= tries) reject(new Error(`server did not answer at ${url}`));
      else setTimeout(tick, 250);
    };
    tick();
  });
}

function capture(url, out) {
  return new Promise((resolve, reject) => {
    execFile(
      chrome,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--hide-scrollbars',
        '--window-size=1280,800',
        '--virtual-time-budget=9000',
        `--screenshot=${out}`,
        url,
      ],
      { timeout: 90000 },
      (err, stdout, stderr) => {
        if (err) reject(new Error(`${stderr || err.message}`));
        else resolve(stdout);
      },
    );
  });
}

const server = spawn(process.execPath, [join(here, 'serve.ts'), '--port', String(port)], {
  stdio: 'inherit',
});

try {
  await waitForServer(`http://127.0.0.1:${port}/index.html`);
  for (const shot of shots) {
    const out = join(here, 'screenshots', shot.name);
    const url = `http://127.0.0.1:${port}/index.html${shot.query}`;
    console.log(`capturing ${shot.name} <- ${shot.query}`);
    await capture(url, out);
    if (!existsSync(out)) throw new Error(`no screenshot written: ${out}`);
    const bytes = statSync(out).size;
    if (bytes > 262144) throw new Error(`${shot.name} is ${bytes} bytes, over the 256 KiB cap`);
    console.log(`  wrote ${out} (${bytes} bytes)`);
  }
  console.log('all screenshots captured');
} finally {
  server.kill('SIGTERM');
}

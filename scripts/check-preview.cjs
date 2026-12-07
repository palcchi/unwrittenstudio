const { spawn } = require('node:child_process');
const { access } = require('node:fs/promises');
const { constants: osConstants } = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const vite = path.join(root, 'node_modules/vite/bin/vite.js');
const browserChecks = ['check-web-pages.cjs', 'check-animation-workflows-web.cjs', 'check-design-workflows-web.cjs', 'check-components-web.cjs', 'check-content-workflows-web.cjs', 'check-responsive-layout-web.cjs', 'check-portfolio-home-web.cjs'];
const host = '127.0.0.1';
const readyTimeout = 20_000;
let server;
let browser;
let serverExit;
let serverError;
let interrupted;
let stopping = false;

const signalCode = (signal) => 128 + (osConstants.signals[signal] || 1);
const delay = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds));

function previewUrl() {
  const value = process.env.PREVIEW_PORT || '4173';
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error('PREVIEW_PORT must be an integer between 1 and 65535.');
  }
  const origin = `http://${host}:${port}`;
  const url = new URL(process.env.VITE_BASE_PATH || '/', `${origin}/`);
  if (url.origin !== origin || url.search || url.hash) {
    throw new Error('VITE_BASE_PATH must be a local path without a query or fragment.');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return { port, url: url.href };
}

function interrupt(signal) {
  interrupted ||= signal;
  browser?.kill(signal);
  server?.kill(signal);
}

async function waitUntilReady(url) {
  const deadline = Date.now() + readyTimeout;
  let lastError = 'No HTTP response';
  while (Date.now() < deadline) {
    if (interrupted) throw new Error(`Interrupted by ${interrupted}.`);
    if (serverError) throw serverError;
    if (serverExit) {
      throw new Error(`Vite preview exited before becoming ready (${serverExit.signal || serverExit.code}).`);
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) {
        await response.body?.cancel();
        return;
      }
      lastError = `HTTP ${response.status}`;
      await response.body?.cancel();
    } catch (error) {
      lastError = error.message;
    }
    await delay(200);
  }
  throw new Error(`Vite preview was not ready at ${url} within ${readyTimeout / 1000}s: ${lastError}`);
}

function waitForExit(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve(code ?? signalCode(signal)));
  });
}

async function stop(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  const closed = new Promise(resolve => child.once('close', resolve));
  const force = setTimeout(() => child.kill('SIGKILL'), 3_000);
  child.kill('SIGTERM');
  await closed;
  clearTimeout(force);
}

async function main() {
  const onSigint = () => interrupt('SIGINT');
  const onSigterm = () => interrupt('SIGTERM');
  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);
  let exitCode = 1;
  try {
    const { port, url } = previewUrl();
    await access(path.join(root, 'dist/index.html')).catch(() => {
      throw new Error('dist/index.html is missing. Run npm run build with the same VITE_BASE_PATH first.');
    });
    server = spawn(process.execPath, [vite, 'preview', '--host', host, '--port', String(port), '--strictPort'], {
      cwd: root,
      env: process.env,
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    server.on('error', error => { serverError = error; });
    server.on('exit', (code, signal) => {
      serverExit = { code, signal };
      if (!stopping) browser?.kill('SIGTERM');
    });
    await waitUntilReady(url);
    if (interrupted) throw new Error(`Interrupted by ${interrupted}.`);
    console.log(`Running browser regression against ${url}`);
    exitCode = 0;
    for (const check of browserChecks) {
      console.log(`Browser suite: ${check}`);
      browser = spawn(process.execPath, [path.join(__dirname, check)], {
        cwd: root,
        env: { ...process.env, URL: url },
        stdio: 'inherit',
      });
      const result = await waitForExit(browser);
      if (result !== 0) exitCode = 1;
      if (interrupted || serverExit || serverError) break;
    }
    if (serverError) throw serverError;
    if (serverExit && !interrupted) {
      throw new Error(`Vite preview exited during browser checks (${serverExit.signal || serverExit.code}).`);
    }
  } catch (error) {
    console.error(error.message);
    exitCode = 1;
  } finally {
    stopping = true;
    await stop(browser);
    await stop(server);
    process.removeListener('SIGINT', onSigint);
    process.removeListener('SIGTERM', onSigterm);
  }
  process.exitCode = interrupted ? signalCode(interrupted) : exitCode;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

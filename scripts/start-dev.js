const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const probes = [
  {
    name: 'frontend',
    url: 'http://127.0.0.1:3000/',
    matches: (body) => body.includes('/@vite/client') && body.includes('/src/main.jsx'),
    directory: path.join(root, 'frontend'),
    command: process.execPath,
    args: [path.join(root, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js'), '--force', '--bypass-lock'],
    ready: 'http://localhost:3000',
  },
  {
    name: 'backend',
    url: 'http://127.0.0.1:5050/api/health',
    matches: (body) => body.status === 'healthy',
    directory: path.join(root, 'backend'),
    command: process.execPath,
    args: [path.join(root, 'backend', 'server.js')],
    ready: 'http://127.0.0.1:5050',
  },
];

async function probe(service) {
  try {
    const response = await fetch(service.url, { signal: AbortSignal.timeout(1200) });
    if (!response.ok) return 'conflict';
    const body = service.name === 'backend' ? await response.json() : await response.text();
    return service.matches(body) ? 'running' : 'conflict';
  } catch (error) {
    return error.name === 'TimeoutError' ? 'unknown' : 'free';
  }
}

async function main() {
  const states = await Promise.all(probes.map(probe));
  for (const [index, state] of states.entries()) {
    if (state === 'conflict' || state === 'unknown') {
      throw new Error('Port for the Planora ' + probes[index].name + ' appears occupied, but the existing service did not identify as Planora. Check port ' + (index === 0 ? '3000' : '5050') + '.');
    }
  }

  const children = [];
  for (const [index, service] of probes.entries()) {
    if (states[index] === 'running') {
      console.log('Planora ' + service.name + ' is already running at ' + service.ready + '; reusing it.');
      continue;
    }
    const child = spawn(service.command, service.args, {
      cwd: service.directory,
      env: process.env,
      stdio: 'inherit',
      windowsHide: true,
    });
    children.push(child);
    child.on('error', (error) => {
      console.error('Could not start the Planora ' + service.name + ': ' + error.message);
      process.exitCode = 1;
    });
    child.on('exit', (code, signal) => {
      if (code !== 0 && code !== null) process.exitCode = code;
      if (signal && !process.exitCode) process.exitCode = 1;
      stopChildren(child);
    });
  }

  if (!children.length) {
    console.log('Planora is ready. No duplicate services were started.');
    return;
  }

  let stopping = false;
  function stopChildren(except) {
    if (stopping) return;
    stopping = true;
    for (const child of children) if (child !== except && child.exitCode === null) child.kill();
  }
  process.on('SIGINT', () => { stopChildren(); });
  process.on('SIGTERM', () => { stopChildren(); });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

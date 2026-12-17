// Dev runner: starts Vite on the first free port from 5173 up, then launches
// Electron pointed at whatever port Vite actually got.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import electron from 'electron';

const server = await createServer({ server: { port: 5173, strictPort: false } });
await server.listen();
const url = server.resolvedUrls?.local?.[0] ?? `http://localhost:${server.config.server.port}/`;
console.log(`Vite dev server: ${url}`);

const app = spawn(electron, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});

const stop = async (code = 0) => {
  await server.close();
  process.exit(code);
};
app.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => app.kill('SIGINT'));
process.on('SIGTERM', () => app.kill('SIGTERM'));

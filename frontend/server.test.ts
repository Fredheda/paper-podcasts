// @vitest-environment node
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const SERVER = fileURLToPath(new URL('./server.js', import.meta.url));

it('server.js listens on loopback unless HOST is set', async () => {
  const env: NodeJS.ProcessEnv = { ...process.env, PORT: '0' };
  delete env.HOST;
  const child = spawn(process.execPath, [SERVER], {
    env,
    stdio: ['ignore', 'pipe', 'inherit']
  });
  try {
    const [log] = (await once(child.stdout, 'data')) as [Buffer];
    expect(log.toString()).toContain('Server is running on 127.0.0.1:');
  } finally {
    child.kill();
  }
});

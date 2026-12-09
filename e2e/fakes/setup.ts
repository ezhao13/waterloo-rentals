import { fork } from 'node:child_process';
import { once } from 'node:events';

// A normal IPC shutdown also closes the database on Windows, where killing a
// Playwright webServer process tree need not deliver SIGTERM to the app.
export default async function setup() {
  const child = fork(new URL('./serve-app.ts', import.meta.url), [], {
    execArgv: ['--import', 'tsx'],
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  const exit = new Promise<number | null>((resolve, reject) => {
    child.once('exit', resolve);
    child.once('error', reject);
  });
  await Promise.race([
    once(child, 'message'),
    exit.then((code) => {
      throw new Error('Test app exited during startup (' + code + ')');
    }),
  ]);
  return async () => {
    if (child.connected) child.send('close');
    const code = await exit;
    if (code !== 0) throw new Error('Test app exited with code ' + code);
  };
}

import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseClipboardArgs, clipboardProjectId, clipboardShellQuote, clipboardHealthMatches } from '../commands/clipboard.js';

const AGRO_JS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'agro.js');

describe('clipboard lifecycle contract', () => {
  it('defaults to port 3500 and parses strict ports', () => {
    expect(parseClipboardArgs(['start'])).toEqual({ help: false, verb: 'start', port: 3500 });
    for (const port of ['1', '3500', '65535']) expect(parseClipboardArgs(['start', '--port', port]).port).toBe(Number(port));
    for (const port of ['', '0', '-1', '65536', '3.5', '1e3', '3500abc', ' 3500', '+3500']) expect(() => parseClipboardArgs(['start', '--port', port])).toThrow(/port/);
    expect(() => parseClipboardArgs(['start', '--port'])).toThrow(/port/);
  });
  it('rejects unknown verbs and arguments', () => {
    for (const args of [['serve'], ['stop', '--port', '3500'], ['start', 'extra'], ['start', '--port', '1', '--port', '2']]) expect(() => parseClipboardArgs(args)).toThrow();
    expect(parseClipboardArgs(['start', '--help']).help).toBe(true);
    expect(parseClipboardArgs(['stop', '-h']).help).toBe(true);
  });
  it('isolates project names and quotes shell metacharacters', () => {
    expect(clipboardProjectId('/a')).not.toBe(clipboardProjectId('/b'));
    expect(clipboardProjectId('/a')).toMatch(/^[a-f0-9]{64}$/);
    expect(clipboardShellQuote("/a b/'$(id)" )).toBe("'/a b/'\"'\"'$(id)'");
  });
  it('requires both service and instance readiness identity', () => {
    expect(clipboardHealthMatches({ service: 'agro-clipboard', instanceId: 'a' }, 'a')).toBe(true);
    expect(clipboardHealthMatches({ service: 'agro-clipboard', instanceId: 'b' }, 'a')).toBe(false);
    expect(clipboardHealthMatches({ service: 'other', instanceId: 'a' }, 'a')).toBe(false);
    expect(clipboardHealthMatches(null, 'a')).toBe(false);
  });
  it('starts and stops on a node with no sandbox marker', async () => {
    const root = mkdtempSync(join(tmpdir(), 'clipboard-host-'));
    const project = join(root, 'project');
    mkdirSync(join(project, '.agro'), { recursive: true });
    const env: NodeJS.ProcessEnv = { ...process.env, AGRO_HOME: join(root, 'home') };
    for (const key of Object.keys(env)) if (key.endsWith('EXECUTION_TARGET') || key === 'SANDBOX_NAME') delete env[key];
    const session = `agro-clipboard-${clipboardProjectId(project)}`;
    try {
      for (const target of [undefined, 'docker-compose']) {
        const call = (...args: string[]) => execFileSync(process.execPath, [AGRO_JS, 'clipboard', ...args], { cwd: project, env: target ? { ...env, AGRO_EXECUTION_TARGET: target } : env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        const listener = createServer();
        await new Promise<void>(done => listener.listen(0, '127.0.0.1', done));
        const port = (listener.address() as { port: number }).port;
        await new Promise<void>((done, fail) => listener.close(e => e ? fail(e) : done()));
        expect(call('start', '--port', String(port))).toMatch(new RegExp(`^http://127\\.0\\.0\\.1:${port}/#token=[a-f0-9]{64}\\n$`));
        expect(call('stop')).toContain('Clipboard stopped');
        expect(() => execFileSync('tmux', ['has-session', '-t', `=${session}`], { stdio: 'pipe' })).toThrow();
      }
    } finally {
      spawnSync('tmux', ['kill-session', '-t', `=${session}`]);
      rmSync(root, { recursive: true, force: true });
    }
  }, 30000);
});

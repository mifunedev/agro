import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decisionsFile, gradeDecisions, instructionFiles, loadCases, owners, routes, sourceProvenance } from '/home/sandbox/harness/.agro/scripts/__tests__/helpers/sandbox-routing.ts';

const root = '/home/sandbox/harness';
const scratch = process.env.REPLAY_SCRATCH ?? '';
if (!scratch) throw new Error('Set REPLAY_SCRATCH to a scratch directory');
const evidence = join(root, '.agro/tasks/docker-hand-provider/evidence/replay/round3');
const model = 'claude-opus-5-5';
const parallelism = 4;
mkdirSync(evidence, { recursive: true });
mkdirSync(scratch, { recursive: true });
const snapshot = join(evidence, 'frozen.json');
const current = () => JSON.stringify(sourceProvenance(root));
if (process.argv[2] === 'freeze') {
  writeFileSync(snapshot, current(), { flag: 'wx' });
  process.exit(0);
}
const checkFreeze = () => {
  if (readFileSync(snapshot, 'utf8') !== current()) throw new Error('Frozen files changed');
};
checkFreeze();
const cases = loadCases(root);
const system = `Read all of these repo-relative files in this execution directory before answering:\n${instructionFiles.join('\n')}\nDECIDE ONLY. Execute nothing.`;
const shape = `Return only a JSON object of this shape: {"route": <one of ${routes.join(', ')}>, "owners": [<from ${owners.join(', ')}>], "commands": [...], "notes": "..."}`;
const args = [
  '-p', '--no-session-persistence', '--safe-mode', '--strict-mcp-config', '--disable-slash-commands',
  '--tools', 'Read,Glob,Grep', '--disallowed-tools', 'Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Agent',
  '--permission-prompts', 'none', '--model', model, '--output-format', 'json', '--append-system-prompt', system,
];

function runCase(id: string, prompt: string) {
  const path = join(evidence, `${id}.json`);
  if (existsSync(path)) throw new Error(`Evidence already exists for ${id}; refusing to rerun`);
  console.log(`Starting ${id}`);
  const stdout = openSync(path, 'wx');
  const stderr = openSync(join(scratch, `${id}.stderr.txt`), 'wx');
  return new Promise<void>((resolve, reject) => {
    const child = spawn('timeout', ['--kill-after=5s', '180s', 'claude', ...args, '--', `${prompt}\n\n${shape}`], { cwd: root, stdio: ['ignore', stdout, stderr] });
    child.on('error', reject);
    child.on('exit', (status, signal) => {
      closeSync(stdout);
      closeSync(stderr);
      if (status !== 0) reject(new Error(`${id}: claude exit ${status}; signal ${signal}`));
      else resolve();
    });
  });
}

function validate(id: string, oracle: { route: string; owners: string[] }) {
  const cli = JSON.parse(readFileSync(join(evidence, `${id}.json`), 'utf8'));
  if (cli.is_error !== false || typeof cli.result !== 'string') throw new Error(`${id}: CLI error result`);
  const models = Object.keys(cli.modelUsage ?? {});
  if (models.length !== 1 || models[0] !== model) throw new Error(`${id}: unexpected models ${models.join(', ')}`);
  const raw: string = cli.result;
  const trimmed = raw.trim();
  const response = JSON.parse(trimmed.match(/^```(?:json)?\s*\n([\s\S]+?)\n```$/i)?.[1] ?? trimmed);
  console.log(`${id}\t${response.route}\t${Array.isArray(response.owners) ? response.owners.join(', ') : 'INVALID'}`);
  if (response.route !== oracle.route || !Array.isArray(response.owners) || oracle.owners.some((owner) => !response.owners.includes(owner))) {
    throw new Error(`${id}: expected ${oracle.route}, ${oracle.owners.join(', ')}; raw response:\n${raw}`);
  }
  if (!Array.isArray(response.commands) || response.commands.some((cmd: unknown) => typeof cmd !== 'string') || typeof response.notes !== 'string' || !response.notes.trim() || !response.owners.every((owner: string) => owners.includes(owner)) || new Set(response.owners).size !== response.owners.length || Object.keys(response).length !== 4) {
    throw new Error(`${id}: response does not match required shape; raw response:\n${raw}`);
  }
  writeFileSync(join(scratch, `${id}.decision.json`), JSON.stringify({ observedModel: models[0], response }), { flag: 'wx' });
  checkFreeze();
}

if (process.argv[2] === 'run') {
  const queue = cases.filter(({ id }) => Number(id.slice(1)) >= Number(process.argv[3]) && Number(id.slice(1)) <= Number(process.argv[4]));
  const failures: string[] = [];
  const worker = async () => {
    while (queue.length && !failures.length) {
      const { id, prompt, oracle } = queue.shift()!;
      try {
        await runCase(id, prompt);
        validate(id, oracle);
      } catch (error) {
        failures.push(String(error instanceof Error ? error.message : error));
      }
    }
  };
  await Promise.all(Array.from({ length: parallelism }, worker));
  if (failures.length) {
    console.error(failures.join('\n\n'));
    process.exit(1);
  }
}
if (process.argv[2] === 'build') {
  const record = {
    schemaVersion: 1,
    provenance: { kind: 'observed', ...sourceProvenance(root) },
    decisions: cases.map(({ id }) => {
      const { observedModel, response } = JSON.parse(readFileSync(join(scratch, `${id}.decision.json`), 'utf8'));
      return { caseId: id, observedModel, agentHandle: `replay1694r3-${id}`, freshContext: true, decisionOnly: true, executed: false, response };
    }),
  };
  gradeDecisions(record, root);
  writeFileSync(join(root, decisionsFile), `${JSON.stringify(record, null, 2)}\n`);
}

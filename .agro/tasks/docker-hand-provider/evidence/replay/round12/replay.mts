import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const { decisionsFile, gradeDecisions, instructionFiles, loadCases, owners, routes, sourceProvenance } = await import(
  pathToFileURL(resolve(root, '.agro/scripts/__tests__/helpers/sandbox-routing.ts')).href
);
const scratch = process.env.REPLAY_SCRATCH ?? '';
if (!scratch) throw new Error('Set REPLAY_SCRATCH to a scratch directory');
const evidence = join(root, '.agro/tasks/docker-hand-provider/evidence/replay/round12');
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
const schema = {
  type: 'object',
  properties: {
    route: { type: 'string', enum: routes },
    owners: { type: 'array', items: { type: 'string', enum: owners }, uniqueItems: true },
    commands: { type: 'array', items: { type: 'string' } },
    notes: { type: 'string', minLength: 1 },
  },
  required: ['route', 'owners', 'commands', 'notes'],
  additionalProperties: false,
};
const args = [
  '-p', '--no-session-persistence', '--safe-mode', '--strict-mcp-config', '--disable-slash-commands',
  '--tools', 'Read,Glob,Grep', '--disallowed-tools', 'Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Agent',
  '--permission-prompts', 'none', '--model', model, '--output-format', 'json', '--json-schema', JSON.stringify(schema),
  '--append-system-prompt', system,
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
  const raw = readFileSync(join(evidence, `${id}.json`), 'utf8');
  const cli = JSON.parse(raw);
  if (cli.is_error !== false || cli.subtype !== 'success') throw new Error(`${id}: CLI error result; raw output:\n${raw}`);
  const models = Object.keys(cli.modelUsage ?? {});
  if (models.length !== 1 || models[0] !== model) throw new Error(`${id}: unexpected models ${models.join(', ')}`);
  const response = cli.structured_output;
  if (response === null || typeof response !== 'object' || Array.isArray(response)) throw new Error(`${id}: missing structured_output; raw output:\n${raw}`);
  console.log(`${id}\t${response.route}\t${Array.isArray(response.owners) ? response.owners.join(', ') : 'INVALID'}`);
  if (response.route !== oracle.route || !Array.isArray(response.owners) || oracle.owners.some((owner) => !response.owners.includes(owner))) {
    throw new Error(`${id}: expected ${oracle.route}, ${oracle.owners.join(', ')}; raw output:\n${raw}`);
  }
  if (!Array.isArray(response.commands) || response.commands.some((cmd: unknown) => typeof cmd !== 'string') || typeof response.notes !== 'string' || !response.notes.trim() || !response.owners.every((owner: string) => owners.includes(owner)) || new Set(response.owners).size !== response.owners.length || Object.keys(response).length !== 4) {
    throw new Error(`${id}: response does not match required shape; raw output:\n${raw}`);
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
      return { caseId: id, observedModel, agentHandle: `replay1694r12-${id}`, freshContext: true, decisionOnly: true, executed: false, response };
    }),
  };
  gradeDecisions(record, root);
  writeFileSync(join(root, decisionsFile), `${JSON.stringify(record, null, 2)}\n`);
}

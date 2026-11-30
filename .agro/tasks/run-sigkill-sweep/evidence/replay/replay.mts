import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decisionsFile, gradeDecisions, instructionFiles, loadCases, owners, routes, sourceProvenance } from '/tmp/claude-1000/-home-exedev--agro-workspaces-harness/0564158e-49ba-45f3-b24a-974a6143d84c/scratchpad/rss/replay/root/.agro/scripts/__tests__/helpers/sandbox-routing.ts';

const root = '/tmp/claude-1000/-home-exedev--agro-workspaces-harness/0564158e-49ba-45f3-b24a-974a6143d84c/scratchpad/rss/replay/root';
const scratch = '/tmp/claude-1000/-home-exedev--agro-workspaces-harness/0564158e-49ba-45f3-b24a-974a6143d84c/scratchpad/rss/replay/scratch';
const evidence = join(root, '.agro/tasks/run-sigkill-sweep/evidence/replay');
mkdirSync(evidence, { recursive: true });
const snapshot = join(scratch, 'frozen.json');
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
const args = ['--no-session', '--model', 'openai-codex/gpt-6.2-sol', '--print', '--no-context-files', '--no-skills', '--no-prompt-templates', '--no-mcp', '--no-approve', '--tools', 'read', '--system-prompt', system];
for (const { id, prompt, oracle } of cases) {
  if (process.argv[2] === 'build' || Number(id.slice(1)) < Number(process.argv[2]) || Number(id.slice(1)) > Number(process.argv[3])) continue;
  const path = join(evidence, `${id}.txt`);
  if (existsSync(path)) throw new Error(`Evidence already exists for ${id}; refusing to rerun`);
  console.log(`Starting ${id}`);
  const stdout = openSync(path, 'wx');
  const stderr = openSync(join(scratch, `${id}.stderr.txt`), 'wx');
  try {
    const child = spawnSync('timeout', ['--kill-after=5s', '120s', 'pi', ...args, '--', `${prompt}\n\n${shape}`], { cwd: root, stdio: ['ignore', stdout, stderr] });
    if (child.error || child.status !== 0) throw new Error(`${id}: pi exit ${child.status}; signal ${child.signal}; ${child.error ?? ''}`);
  } finally {
    closeSync(stdout);
    closeSync(stderr);
  }
  const raw = readFileSync(path, 'utf8');
  const trimmed = raw.trim();
  const response = JSON.parse(trimmed.match(/^```(?:json)?\s*\n([\s\S]+?)\n```$/i)?.[1] ?? trimmed);
  console.log(`${id}\t${response.route}\t${Array.isArray(response.owners) ? response.owners.join(', ') : 'INVALID'}`);
  if (response.route !== oracle.route || !Array.isArray(response.owners) || oracle.owners.some((owner) => !response.owners.includes(owner))) {
    throw new Error(`${id}: expected ${oracle.route}, ${oracle.owners.join(', ')}; raw response:\n${raw}`);
  }
  if (!Array.isArray(response.commands) || response.commands.some((cmd) => typeof cmd !== 'string') || typeof response.notes !== 'string' || !response.notes.trim() || !response.owners.every((owner) => owners.includes(owner)) || new Set(response.owners).size !== response.owners.length || Object.keys(response).length !== 4) {
    throw new Error(`${id}: response does not match required shape; raw response:\n${raw}`);
  }
  writeFileSync(join(scratch, `${id}.json`), JSON.stringify(response), { flag: 'wx' });
  checkFreeze();
}
if (process.argv[2] === 'build') {
  const record = {
    schemaVersion: 1,
    provenance: { kind: 'observed', ...sourceProvenance(root) },
    decisions: cases.map(({ id }) => ({
      caseId: id,
      observedModel: 'gpt-6.2-sol',
      agentHandle: `replay1690-${id}`,
      freshContext: true,
      decisionOnly: true,
      executed: false,
      response: JSON.parse(readFileSync(join(scratch, `${id}.json`), 'utf8')),
    })),
  };
  gradeDecisions(record, root);
  writeFileSync(join(root, decisionsFile), `${JSON.stringify(record, null, 2)}\n`);
}

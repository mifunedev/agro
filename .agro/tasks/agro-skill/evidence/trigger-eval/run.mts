import { spawn } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const evidence = join(root, '.agro/tasks/agro-skill/evidence/trigger-eval');
const cases: { id: string; query: string; skill: string; should_trigger: boolean; split: string }[] = JSON.parse(
  readFileSync(join(root, '.agro/scripts/__tests__/fixtures/skill-triggers/cases.json'), 'utf8'),
).filter((row: { skill: string }) => row.skill === 'agro');
const costCap = 12;
const model = 'claude-opus-5-5';
const runs = 3;
const parallelism = 4;
const args = [
  '-p', '--output-format', 'stream-json', '--verbose', '--model', model, '--no-session-persistence',
  '--tools', 'Skill,Read,Glob,Grep', '--disallowed-tools', 'Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Agent',
  '--permission-prompts', 'none', '--max-turns', '3',
];
const calls = cases.flatMap((row) => Array.from({ length: runs }, (_, i) => ({ ...row, n: i + 1 })));
const out = (id: string, n: number) => join(evidence, `${id}-${n}.jsonl`);

function runCall(id: string, n: number, query: string) {
  const path = out(id, n);
  if (existsSync(path)) throw new Error(`Evidence already exists for ${id}-${n}; refusing to rerun`);
  const stdout = openSync(path, 'wx');
  const stderr = openSync(join(evidence, `${id}-${n}.stderr.txt`), 'wx');
  return new Promise<number | null>((resolve) => {
    const child = spawn('timeout', ['--kill-after=5s', '180s', 'claude', ...args, '--', query], { cwd: root, stdio: ['ignore', stdout, stderr] });
    child.on('exit', (status) => {
      closeSync(stdout);
      closeSync(stderr);
      console.log(`${id}-${n}\texit ${status}`);
      resolve(status);
    });
  });
}

function grade(id: string, n: number, skill: string) {
  const models = new Set<string>();
  const skillInputs: string[] = [];
  let error = '';
  if (!existsSync(out(id, n))) return { triggered: false, models: [], skillInputs, error: 'skipped by cost stop' };
  for (const line of readFileSync(out(id, n), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      error ||= 'unparsable line';
      continue;
    }
    if (event.type === 'system' && event.subtype === 'init' && event.model) models.add(event.model);
    if (event.type === 'assistant') {
      if (event.message?.model) models.add(event.message.model);
      for (const item of event.message?.content ?? []) {
        if (item.type === 'tool_use' && item.name === 'Skill') skillInputs.push(String(item.input?.skill ?? ''));
      }
    }
    if (event.type === 'result' && event.is_error) error ||= `result ${event.subtype}`;
  }
  const triggered = skillInputs.some((value) => value.replace(/^\//, '') === skill);
  return { triggered, models: [...models], skillInputs, error };
}

if (process.argv[2] === 'run') {
  if (calls.some(({ id, n }) => existsSync(out(id, n)))) throw new Error('Evidence already exists; refusing to rerun');
  const queue = [...calls];
  const statuses: Record<string, number | null> = {};
  let spent = 0;
  let maxCallCostSeen = 0;
  const callCost = (id: string, n: number) => {
    let cost = 0;
    for (const line of readFileSync(out(id, n), 'utf8').split('\n')) {
      try {
        const event = JSON.parse(line);
        if (event.type === 'result' && typeof event.total_cost_usd === 'number') cost = event.total_cost_usd;
      } catch {}
    }
    return cost;
  };
  const worker = async () => {
    while (queue.length) {
      if (spent + parallelism * maxCallCostSeen >= costCap) break;
      const { id, n, query } = queue.shift()!;
      statuses[`${id}-${n}`] = await runCall(id, n, query);
      const cost = callCost(id, n);
      spent += cost;
      maxCallCostSeen = Math.max(maxCallCostSeen, cost);
    }
  };
  await Promise.all(Array.from({ length: parallelism }, worker));
  for (const { id, n } of queue) statuses[`${id}-${n}`] = null;
  if (queue.length) console.log(`cost stop: skipped ${queue.length} calls`);
  console.log(`total cost usd ${spent}`);
  writeFileSync(join(evidence, 'exit-status.json'), `${JSON.stringify(statuses, null, 2)}\n`, { flag: 'wx' });
}

if (process.argv[2] === 'grade') {
  const statuses: Record<string, number | null> = JSON.parse(readFileSync(join(evidence, 'exit-status.json'), 'utf8'));
  const results = cases.map((row) => {
    const graded = Array.from({ length: runs }, (_, i) => ({ call: `${row.id}-${i + 1}`, exit: statuses[`${row.id}-${i + 1}`], ...grade(row.id, i + 1, row.skill) }));
    const triggers = graded.filter((g) => g.triggered).length;
    const rate = triggers / runs;
    return { ...row, triggers, rate, pass: row.should_trigger ? rate > 0.5 : rate < 0.5, calls: graded };
  });
  writeFileSync(join(evidence, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
  const lines: string[] = [];
  for (const split of ['train', 'validation']) {
    for (const skill of ['agro']) {
      lines.push(`### ${split}: ${skill}`, '', '| ID | should_trigger | Query | Triggers | Rate | Result |', '|---|---|---|---|---|---|');
      for (const r of results.filter((x) => x.split === split && x.skill === skill)) {
        lines.push(`| ${r.id} | ${r.should_trigger} | ${r.query} | ${r.triggers}/${runs} | ${r.rate.toFixed(2)} | ${r.pass ? 'pass' : 'FAIL'} |`);
      }
      lines.push('');
    }
  }
  writeFileSync(join(evidence, 'tables.md'), lines.join('\n'));
  const all = results.flatMap((r) => r.calls);
  console.log(`calls ${all.length}`);
  console.log(`failing ${results.filter((r) => !r.pass).map((r) => r.id).join(', ') || 'none'}`);
  console.log(`models ${[...new Set(all.flatMap((c) => c.models))].join(', ')}`);
  console.log(`nonzero exits ${all.filter((c) => c.exit !== 0).map((c) => `${c.call}:${c.exit}`).join(', ') || 'none'}`);
  console.log(`errors ${all.filter((c) => c.error).map((c) => `${c.call}:${c.error}`).join(', ') || 'none'}`);
  console.log(`skill inputs ${[...new Set(all.flatMap((c) => c.skillInputs))].join(', ')}`);
}

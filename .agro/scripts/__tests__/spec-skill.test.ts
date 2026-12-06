import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const skill = join(root, ".agro/skills/spec");
const entrypoint = () => readFileSync(join(skill, "SKILL.md"), "utf8");
const parts = ["Scope", "Evidence", "Design", "Mock", "Kanban", "Gantt"];
const references = ["scope", "evidence", "design", "mock", "kanban", "gantt", "serve"];
const referenceSections = ["Inputs", "Method", "Output", "Completion check"];
const template = () => readFileSync(join(skill, "assets/spec-template.html"), "utf8");
const serveScript = join(skill, "scripts/serve.py");
const hasSs = spawnSync("ss", ["-V"]).status === 0;

function localLinks(text: string): string[] {
  return [...text.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^[a-z]+:/i.test(target));
}

function section(text: string, heading: string): string {
  const start = text.indexOf(`## ${heading}\n`);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  const next = text.indexOf("\n## ", start + 1);
  return text.slice(start, next === -1 ? undefined : next);
}

describe("spec skill", () => {
  it("exposes one canonical entrypoint with trigger-rich metadata", () => {
    const text = entrypoint();
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1];
    expect(frontmatter).toBeDefined();
    expect(frontmatter).toMatch(/^name: spec$/m);
    expect(frontmatter).not.toMatch(/^(context|model|hooks):/m);
    const description = /^description: \|\n((?:  .*(?:\n|$))+)/m.exec(frontmatter!)?.[1].trim();
    expect(description).toBeTruthy();
    expect(description!.length).toBeLessThanOrEqual(1024);
    expect(description).toContain("TRIGGER when:");
    for (const trigger of ["spec page", "kanban", "gantt", "HTML spec"]) {
      expect(description).toContain(trigger);
    }
    const negative = description!.slice(description!.indexOf("Do NOT trigger"));
    expect(description).toContain("Do NOT trigger");
    expect(negative).toContain("prd.md");
    expect(negative).toContain("/prd");
    expect(text.trimEnd().split("\n").length).toBeLessThan(500);
  });

  it("lists the six parts in order with Evidence right after Scope", () => {
    const text = entrypoint();
    const listed = [...section(text, "Parts").matchAll(/^\d+\. \*\*([A-Za-z]+)\*\*/gm)].map((match) => match[1]);
    expect(listed).toEqual(parts);
    expect(text).toContain("The operator decided to put Evidence right after Scope.");
    expect(text).toContain("The evidence comes from a reproduction, and the reproduction runs after the agent sets the scope.");
    expect(text).toContain("Omit the tab of each part without content.");
    expect(text).toContain("The Scope part names each omitted part and the reason for the omission.");
  });

  it("states the page rule and the record rule", () => {
    const text = entrypoint();
    expect(text).toContain(
      "The page is one self-contained HTML file for any static host, with no network request. The only sibling files are the relative evidence images.",
    );
    expect(text).toContain(
      "`prd.md` and `prd.json` stay the record for `/delegate`. The spec page shows the record and never replaces the record.",
    );
  });

  it("links each part reference, the serve reference, and the template", () => {
    const text = entrypoint();
    const links = localLinks(text);
    for (const name of references) expect(links).toContain(`references/${name}.md`);
    expect(links).toContain("assets/spec-template.html");
    for (const target of links) {
      expect(existsSync(resolve(skill, target)), target).toBe(true);
    }
  });

  it("gives each reference the four headings in order", () => {
    for (const name of references) {
      const text = readFileSync(join(skill, "references", `${name}.md`), "utf8");
      const headings = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
      expect(headings.filter((heading) => heading !== "Contents"), name).toEqual(referenceSections);
    }
  });

  it("ships a self-contained template with the six tabs in order", () => {
    const html = template();
    const tabs = [...html.matchAll(/<[^>]*\brole="tab"[^>]*>/g)].map((match) => /\bid="([^"]+)"/.exec(match[0])?.[1]);
    expect(tabs).toEqual(parts.map((part) => `tab-${part.toLowerCase()}`));
    expect(html.match(/\bconst STORIES\b/g)).toHaveLength(1);
    expect(html.match(/id="scope-table"/g)).toHaveLength(1);
    const scopeView = html.slice(html.indexOf('id="view-scope"'), html.indexOf('id="view-evidence"'));
    expect(scopeView).toContain('id="scope-table"');
    expect(scopeView).toContain('id="scope-omitted"');
    const columns = /const COLUMNS = \[([\s\S]*?)\];/.exec(html)?.[1];
    expect(columns).toBeDefined();
    expect([...columns!.matchAll(/name: "([^"]+)"/g)].map((match) => match[1])).toEqual(["Backlog", "In progress", "Review", "Done"]);
    expect(html).not.toMatch(/\b(?:src|href)\s*=\s*["']?\s*https?:\/\//i);
    expect(html).not.toMatch(/url\(\s*["']?https?:|@import|<link\b|<script\b[^>]*\bsrc=/i);
    expect(html).not.toMatch(/localStorage|sessionStorage|\bfetch\(|XMLHttpRequest/);
    expect(html).not.toMatch(/<!--|\/\*|^\s*\/\/ /m);
  });
});

describe("spec serve.py", () => {
  const children: ChildProcess[] = [];
  const site = mkdtempSync(join(tmpdir(), "spec-serve-"));
  writeFileSync(join(site, "spec.html"), "<!DOCTYPE html><title>spec</title>");
  mkdirSync(join(site, "evidence"));
  writeFileSync(join(site, "evidence", "notes.md"), "notes");

  afterAll(() => {
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    rmSync(site, { recursive: true, force: true });
  });

  function freePort(): Promise<number> {
    return new Promise((done, fail) => {
      const probe = createServer();
      probe.once("error", fail);
      probe.listen(0, "127.0.0.1", () => {
        const address = probe.address();
        const port = typeof address === "object" && address ? address.port : 0;
        probe.close(() => done(port));
      });
    });
  }

  function start(port: number, passphrase: string) {
    const child = spawn("python3", [serveScript, "--port", String(port), "--directory", site], {
      env: { ...process.env, SPEC_PASSPHRASE: passphrase },
      stdio: ["ignore", "pipe", "pipe"],
    });
    children.push(child);
    let stdout = "";
    let stderr = "";
    child.stdout!.on("data", (chunk) => { stdout += chunk; });
    child.stderr!.on("data", (chunk) => { stderr += chunk; });
    const exited = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
    const ready = new Promise<void>((done, fail) => {
      const timer = setTimeout(() => fail(new Error(`serve.py not ready: ${stderr}`)), 10000);
      child.stdout!.on("data", () => { if (stdout.includes("serving ")) { clearTimeout(timer); done(); } });
      void exited.then((code) => { clearTimeout(timer); fail(new Error(`serve.py exited ${code}: ${stderr}`)); });
    });
    return { child, ready, exited, output: () => ({ stdout, stderr }) };
  }

  function stop(child: ChildProcess): Promise<void> {
    if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
    return new Promise((done) => { child.once("exit", () => done()); child.kill("SIGTERM"); });
  }

  const basic = (user: string, secret: string) => ({ Authorization: `Basic ${Buffer.from(`${user}:${secret}`).toString("base64")}` });

  it("gates the folder behind a set passphrase, binds only 127.0.0.1, and refuses a busy port", async () => {
    const port = await freePort();
    const secret = "test-only-passphrase";
    const server = start(port, secret);
    try {
      await server.ready;
      const url = `http://127.0.0.1:${port}/spec.html`;
      const anonymous = await fetch(url);
      expect(anonymous.status).toBe(401);
      expect(anonymous.headers.get("www-authenticate")).toMatch(/^Basic /);
      expect((await fetch(url, { headers: basic("spec", "wrong") })).status).toBe(401);
      const granted = await fetch(url, { headers: basic("spec", secret) });
      expect(granted.status).toBe(200);
      expect(await granted.text()).toContain("<title>spec</title>");
      if (hasSs) {
        const listeners = spawnSync("ss", ["-ltnH", `sport = :${port}`], { encoding: "utf8" }).stdout
          .trim().split("\n").filter(Boolean).map((line) => line.trim().split(/\s+/)[3]);
        expect(listeners).toEqual([`127.0.0.1:${port}`]);
      }
      const busy = start(port, secret);
      busy.ready.catch(() => undefined);
      expect(await busy.exited).not.toBe(0);
      expect(busy.output().stderr).toContain(`cannot bind 127.0.0.1:${port}`);
      expect(server.output().stdout).not.toContain(secret);
      expect(server.output().stderr).not.toContain(secret);
    } finally {
      await stop(server.child);
    }
  });

  it("prints a generated passphrase once when SPEC_PASSPHRASE is unset", async () => {
    const port = await freePort();
    const server = start(port, "");
    try {
      await server.ready;
      const { stdout } = server.output();
      const secret = /^passphrase: (\S+)$/m.exec(stdout)?.[1];
      expect(secret).toBeTruthy();
      expect(stdout.split(secret!).length - 1).toBe(1);
      const url = `http://127.0.0.1:${port}/spec.html`;
      expect((await fetch(url)).status).toBe(401);
      expect((await fetch(url, { headers: basic("any", secret!) })).status).toBe(200);
      expect(server.output().stderr).not.toContain(secret!);
    } finally {
      await stop(server.child);
    }
  });

  it("redirects the bare root to the page so the cloudflared probe passes, and lists no directory", async () => {
    const port = await freePort();
    const secret = "test-only-passphrase";
    const server = start(port, secret);
    try {
      await server.ready;
      const base = `http://127.0.0.1:${port}`;
      for (const method of ["GET", "HEAD"]) {
        const root = await fetch(`${base}/`, { method, redirect: "manual" });
        expect(root.status, method).toBe(302);
        expect(root.headers.get("location"), method).toBe("/spec.html");
        expect(await root.text(), method).toBe("");
      }
      expect(spawnSync("curl", ["-fsS", "-o", "/dev/null", base]).status).toBe(0);
      expect((await fetch(`${base}/spec.html`)).status).toBe(401);
      expect((await fetch(`${base}/evidence/`)).status).toBe(401);
      expect((await fetch(`${base}/evidence/`, { headers: basic("spec", secret) })).status).toBe(404);
      expect((await fetch(`${base}/evidence/notes.md`, { headers: basic("spec", secret) })).status).toBe(200);
    } finally {
      await stop(server.child);
    }
  });

  it("refuses a passphrase shorter than 16 characters without echoing it", async () => {
    const port = await freePort();
    const short = "fifteen-chars-x";
    expect(short).toHaveLength(15);
    const server = start(port, short);
    server.ready.catch(() => undefined);
    expect(await server.exited).not.toBe(0);
    expect(server.output().stderr).toContain("SPEC_PASSPHRASE");
    expect(server.output().stderr).not.toContain(short);
    expect(server.output().stdout).not.toContain(short);
  });

  it("uses only the Python standard library and writes no file", () => {
    const source = readFileSync(serveScript, "utf8");
    const imports = [...source.matchAll(/^(?:import|from) (\w+)/gm)].map((match) => match[1]);
    expect(imports.sort()).toEqual(["argparse", "base64", "binascii", "functools", "hmac", "http", "os", "secrets", "sys"]);
    expect(source).not.toMatch(/open\(|write_text|write_bytes|\.env\b/);
    expect(source).toContain("hmac.compare_digest");
    expect(source).toContain('HOST = "127.0.0.1"');
    expect(source.split("\n").slice(1).some((line) => /^\s*#/.test(line))).toBe(false);
  });
});

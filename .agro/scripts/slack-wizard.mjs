#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkAppToken, checkBotToken, formatFailure, redactTokens } from "./slack-preflight.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FALLBACK_AGRO_CLI = resolve(SCRIPT_DIR, "../cli/dist/agro.js");

export const TOKEN_SPECS = [
  {
    key: "PI_SLACK_APP_TOKEN",
    label: "App-Level Token",
    prefix: "xapp-",
    settingsPath: "Basic Information -> App-Level Tokens",
    hint: "Generate an App-Level Token with the connections:write scope (xapp-).",
    validate: checkAppToken,
  },
  {
    key: "PI_SLACK_BOT_TOKEN",
    label: "Bot User OAuth Token",
    prefix: "xoxb-",
    settingsPath: "OAuth & Permissions -> Bot User OAuth Token",
    hint: "Copy the Bot User OAuth Token after installing the app (xoxb-).",
    validate: checkBotToken,
  },
];

export function parseArgs(argv) {
  let envFile = "";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--env-file" && i + 1 < argv.length) {
      envFile = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--env-file=")) {
      envFile = arg.slice("--env-file=".length);
    }
  }
  return { envFile };
}

export function shouldUseColor(env = process.env, stdout = process.stdout) {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") {
    return false;
  }
  return Boolean(stdout && stdout.isTTY);
}

function createColors(enabled) {
  const wrap = (code) => (text) => (enabled ? `\x1b[${code}m${text}\x1b[0m` : text);
  return {
    bold: wrap("1"),
    dim: wrap("2"),
    red: wrap("31"),
    green: wrap("32"),
    yellow: wrap("33"),
    cyan: wrap("36"),
  };
}

export function findMissingSpecs(env = process.env) {
  return TOKEN_SPECS.filter((spec) => !env[spec.key]);
}

function skipEscapeSequence(text, index) {
  const next = text[index + 1];
  if (next === "[") {
    let j = index + 2;
    while (j < text.length) {
      const code = text.charCodeAt(j);
      if (code >= 0x40 && code <= 0x7e) {
        return j;
      }
      j += 1;
    }
    return text.length - 1;
  }
  if (next === "O") {
    return Math.min(index + 2, text.length - 1);
  }
  return -1;
}

async function readMaskedInput(promptText, { stdin, stdout }) {
  const canRaw = Boolean(stdin.isTTY && typeof stdin.setRawMode === "function");
  const wasRaw = Boolean(canRaw && stdin.isRaw);
  if (canRaw) {
    stdin.setRawMode(true);
  }
  stdin.resume();

  let onData;
  let onEnd;
  try {
    return await new Promise((resolveInput) => {
      let buffer = "";
      let done = false;

      const finish = (result) => {
        if (done) return;
        done = true;
        resolveInput(result);
      };

      onData = (chunk) => {
        const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
        for (let i = 0; i < text.length; i += 1) {
          const ch = text[i];
          if (ch === "\x03" || ch === "\x04") {
            stdout.write("\n");
            finish({ canceled: true, value: "" });
            return;
          }
          if (ch === "\x1b") {
            const skipTo = skipEscapeSequence(text, i);
            if (skipTo >= 0) {
              i = skipTo;
              continue;
            }
            stdout.write("\n");
            finish({ canceled: true, value: "" });
            return;
          }
          if (ch === "\r" || ch === "\n") {
            stdout.write("\n");
            finish({ canceled: false, value: buffer });
            return;
          }
          if (ch === "\x7f" || ch === "\x08") {
            if (buffer.length > 0) {
              buffer = buffer.slice(0, -1);
              stdout.write("\b \b");
            }
            continue;
          }
          if (ch.charCodeAt(0) >= 0x20) {
            buffer += ch;
            stdout.write("*");
          }
        }
      };

      onEnd = () => {
        stdout.write("\n");
        finish({ canceled: true, value: "" });
      };

      stdin.on("data", onData);
      stdin.on("end", onEnd);
      stdout.write(promptText);
    });
  } finally {
    if (onData) stdin.off("data", onData);
    if (onEnd) stdin.off("end", onEnd);
    stdin.pause();
    if (canRaw) {
      stdin.setRawMode(wasRaw);
    }
  }
}

async function readRetryChoice(keyName, { stdin, stdout, colors }) {
  const canRaw = Boolean(stdin.isTTY && typeof stdin.setRawMode === "function");
  const wasRaw = Boolean(canRaw && stdin.isRaw);
  if (canRaw) {
    stdin.setRawMode(true);
  }
  stdin.resume();

  let onData;
  let onEnd;
  try {
    return await new Promise((resolveChoice) => {
      let done = false;

      const finish = (choice) => {
        if (done) return;
        done = true;
        resolveChoice(choice);
      };

      onData = (chunk) => {
        const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
        for (let i = 0; i < text.length; i += 1) {
          const ch = text[i];
          if (ch === "r" || ch === "R" || ch === "\r" || ch === "\n") {
            stdout.write("retry\n");
            finish("retry");
            return;
          }
          if (ch === "c" || ch === "C" || ch === "\x03" || ch === "\x04") {
            stdout.write("cancel\n");
            finish("cancel");
            return;
          }
          if (ch === "\x1b") {
            const skipTo = skipEscapeSequence(text, i);
            if (skipTo >= 0) {
              i = skipTo;
              continue;
            }
            stdout.write("cancel\n");
            finish("cancel");
            return;
          }
        }
      };

      onEnd = () => {
        stdout.write("\n");
        finish("cancel");
      };

      stdin.on("data", onData);
      stdin.on("end", onEnd);
      stdout.write(colors.yellow(`Retry ${keyName}? [r] Retry / [c] Cancel: `));
    });
  } finally {
    if (onData) stdin.off("data", onData);
    if (onEnd) stdin.off("end", onEnd);
    stdin.pause();
    if (canRaw) {
      stdin.setRawMode(wasRaw);
    }
  }
}

async function readConfirmChoice(storagePath, { stdin, stdout, colors }) {
  const canRaw = Boolean(stdin.isTTY && typeof stdin.setRawMode === "function");
  const wasRaw = Boolean(canRaw && stdin.isRaw);
  if (canRaw) {
    stdin.setRawMode(true);
  }
  stdin.resume();

  let onData;
  let onEnd;
  try {
    return await new Promise((resolveChoice) => {
      let done = false;

      const finish = (confirmed) => {
        if (done) return;
        done = true;
        resolveChoice(confirmed);
      };

      onData = (chunk) => {
        const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
        for (let i = 0; i < text.length; i += 1) {
          const ch = text[i];
          if (ch === "y" || ch === "Y") {
            stdout.write("yes\n");
            finish(true);
            return;
          }
          if (ch === "n" || ch === "N" || ch === "c" || ch === "C" || ch === "\r" || ch === "\n" || ch === "\x03" || ch === "\x04") {
            stdout.write("no\n");
            finish(false);
            return;
          }
          if (ch === "\x1b") {
            const skipTo = skipEscapeSequence(text, i);
            if (skipTo >= 0) {
              i = skipTo;
              continue;
            }
            stdout.write("no\n");
            finish(false);
            return;
          }
        }
      };

      onEnd = () => {
        stdout.write("\n");
        finish(false);
      };

      stdin.on("data", onData);
      stdin.on("end", onEnd);
      stdout.write(colors.yellow(`Save to ${storagePath}? [y/N]: `));
    });
  } finally {
    if (onData) stdin.off("data", onData);
    if (onEnd) stdin.off("end", onEnd);
    stdin.pause();
    if (canRaw) {
      stdin.setRawMode(wasRaw);
    }
  }
}

export function resolveProjectRootForEnv(envFile, env = process.env) {
  if (envFile) {
    const envDir = dirname(resolve(envFile));
    return basename(envDir) === ".devcontainer" ? dirname(envDir) : envDir;
  }
  if (env.HARNESS) return resolve(env.HARNESS);
  if (env.AGRO_PROJECT_ROOT) return resolve(env.AGRO_PROJECT_ROOT);
  return process.cwd();
}

export function persistSecretKey(key, value, { envFile = "", env = process.env, agroBin } = {}) {
  const cwd = resolveProjectRootForEnv(envFile, env);
  const configuredBin = agroBin ?? env.AGRO_BIN;
  const spawnOpts = {
    cwd,
    env,
    input: `${value}\n`,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  };

  let result;
  if (configuredBin) {
    result = spawnSync(configuredBin, ["secret", "set", key], spawnOpts);
  } else {
    result = spawnSync("agro", ["secret", "set", key], spawnOpts);
    if (result.error && result.error.code === "ENOENT") {
      result = spawnSync(process.execPath, [FALLBACK_AGRO_CLI, "secret", "set", key], spawnOpts);
    }
  }

  if (result.error) {
    return { ok: false, status: 1, detail: result.error.message };
  }
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || `exit code ${result.status}`).trim();
    return { ok: false, status: result.status ?? 1, detail };
  }
  return { ok: true, status: 0, detail: "" };
}

export async function runWizard(options = {}) {
  const env = options.env ?? process.env;
  const stdin = options.stdin ?? process.stdin;
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const envFile = options.envFile ?? "";
  const storagePath = envFile || resolve(resolveProjectRootForEnv(envFile, env), ".env");
  const colors = createColors(shouldUseColor(env, stdout));
  const stderrColors = createColors(shouldUseColor(env, stderr));

  const missingSpecs = findMissingSpecs(env);
  if (missingSpecs.length === 0) {
    return { canceled: false, saved: false, failed: false, validated: {}, envFile: storagePath };
  }

  stdout.write(`${colors.bold("Slack Setup Wizard")}\n`);
  const validated = {};
  const totalSteps = missingSpecs.length;

  for (let i = 0; i < totalSteps; i += 1) {
    const spec = missingSpecs[i];
    const stepLabel = `Step ${i + 1} of ${totalSteps}`;
    stdout.write(`\n${colors.cyan(`${stepLabel}: ${spec.key} (${spec.label})`)}\n`);
    stdout.write(`  Slack settings: ${colors.bold(spec.settingsPath)}\n`);
    stdout.write(`  ${colors.dim(spec.hint)}\n`);
    stdout.write(`  ${colors.dim("Input is hidden. Press Esc or Ctrl-C to cancel.")}\n`);

    while (true) {
      const input = await readMaskedInput(`Enter ${spec.key} (${spec.prefix}...): `, {
        stdin,
        stdout,
      });

      if (input.canceled) {
        stdout.write(`${colors.yellow("Setup canceled. No changes were written.")}\n`);
        return { canceled: true, saved: false, failed: false, validated: {}, envFile: storagePath };
      }

      const token = input.value.trim();
      stdout.write(`${colors.dim(`Validating ${spec.key}...`)}\n`);
      const result = await spec.validate(token, {
        apiBaseUrl: options.apiBaseUrl,
        timeoutMs: options.timeoutMs,
        fetchImpl: options.fetchImpl,
        manifestPath: options.manifestPath,
      });

      if (result.ok) {
        validated[spec.key] = token;
        stdout.write(`${colors.green(`Validated ${spec.key}.`)}\n`);
        break;
      }

      const formatted = redactTokens(formatFailure(result, [token]), [token]);
      stdout.write(colors.red(formatted));

      const choice = await readRetryChoice(spec.key, { stdin, stdout, colors });
      if (choice === "cancel") {
        stdout.write(`${colors.yellow("Setup canceled. No changes were written.")}\n`);
        return { canceled: true, saved: false, failed: false, validated: {}, envFile: storagePath };
      }
    }
  }

  const keysToSave = Object.keys(validated);
  stdout.write(`\n${colors.bold("Review and confirm")}\n`);
  stdout.write(`  Storage file: ${colors.cyan(storagePath)}\n`);
  stdout.write(`  Keys to save: ${keysToSave.join(", ")}\n`);

  const confirmed = await readConfirmChoice(storagePath, { stdin, stdout, colors });
  if (!confirmed) {
    stdout.write(`${colors.yellow("Setup canceled. No changes were written.")}\n`);
    return { canceled: true, saved: false, failed: false, validated: {}, envFile: storagePath };
  }

  const persistImpl = options.persistSecret ?? persistSecretKey;
  const allTokens = Object.values(validated);
  for (const key of keysToSave) {
    const saveResult = await persistImpl(key, validated[key], {
      envFile: storagePath,
      env,
      agroBin: options.agroBin,
    });
    if (!saveResult.ok) {
      const detail = redactTokens(saveResult.detail, allTokens);
      stderr.write(stderrColors.red(`Failed to save ${key} via agro secret set: ${detail}\n`));
      return { canceled: false, saved: false, failed: true, validated: {}, envFile: storagePath };
    }
  }

  stdout.write(`${colors.green("Saved Slack tokens via agro secret set.")}\n`);
  return { canceled: false, saved: true, failed: false, validated, envFile: storagePath };
}

const isDirectRun =
  Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const { envFile } = parseArgs(process.argv.slice(2));
  const result = await runWizard({ envFile });
  process.exit(result.failed ? 1 : 0);
}

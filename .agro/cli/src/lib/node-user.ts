import { readFileSync } from "node:fs";

export const LEGACY_NODE_USER = "sandbox";
export const NODE_USER = "mifune";
export const NODE_USER_LABEL = "agro.node.user";
export const NODE_UID = 1000;

export const USER_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;

export function nodeUserOf(label: string | null | undefined): string {
  const user = label?.trim() ?? "";
  return USER_NAME.test(user) ? user : LEGACY_NODE_USER;
}

export function nodeHome(user: string): string {
  return `/home/${user}`;
}

export interface NodeAccount {
  name: string;
  home: string;
}

export type PasswdReader = () => string;

export const readPasswd: PasswdReader = () => readFileSync("/etc/passwd", "utf8");

export function nodeAccount(
  read: PasswdReader = readPasswd,
  env: NodeJS.ProcessEnv = process.env,
): NodeAccount | undefined {
  let text: string;
  try {
    text = read();
  } catch {
    return undefined;
  }
  const accounts = text
    .split("\n")
    .map((line) => line.split(":"))
    .filter((fields) => fields.length >= 7 && USER_NAME.test(fields[0]))
    .map((fields) => ({ name: fields[0], uid: fields[2], home: fields[5] || nodeHome(fields[0]) }));
  const projectRoot = env.AGRO_PROJECT_ROOT ?? "";
  const holders = accounts
    .filter((account) => projectRoot !== "" && account.home !== "/" && (projectRoot === account.home || projectRoot.startsWith(`${account.home}/`)))
    .sort((a, b) => b.home.length - a.home.length);
  const found =
    holders[0] ??
    accounts.find((account) => account.uid === String(NODE_UID)) ??
    accounts.find((account) => account.home === nodeHome(account.name));
  return found === undefined ? undefined : { name: found.name, home: found.home };
}

export function nodeHomeOf(
  uid: number,
  home: string,
  read: PasswdReader = readPasswd,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return (uid === 0 ? nodeAccount(read, env)?.home : undefined) ?? home;
}

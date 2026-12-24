import { readFileSync } from "node:fs";

export const LEGACY_NODE_USER = "sandbox";
export const NODE_USER = "mifune";
export const NODE_USER_LABEL = "agro.node.user";
export const NODE_UID = 1000;

const USER_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;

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

export function nodeAccount(read: PasswdReader = readPasswd): NodeAccount | undefined {
  let text: string;
  try {
    text = read();
  } catch {
    return undefined;
  }
  const found = text
    .split("\n")
    .map((line) => line.split(":"))
    .find((fields) => fields.length >= 7 && fields[2] === String(NODE_UID) && USER_NAME.test(fields[0]));
  return found === undefined ? undefined : { name: found[0], home: found[5] || nodeHome(found[0]) };
}

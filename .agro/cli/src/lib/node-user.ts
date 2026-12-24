export const LEGACY_NODE_USER = "sandbox";
export const NODE_USER = "mifune";
export const NODE_USER_LABEL = "agro.node.user";

const USER_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;

export function nodeUserOf(label: string | null | undefined): string {
  const user = label?.trim() ?? "";
  return USER_NAME.test(user) ? user : LEGACY_NODE_USER;
}

export function nodeHome(user: string): string {
  return `/home/${user}`;
}

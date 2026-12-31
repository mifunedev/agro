export const MAX_ISSUE_NUMBER = 2_147_483_647;
export const MAX_ISSUE_TITLE_LENGTH = 1024;

const ISSUE_STATES = ["open", "closed"] as const;
const ACCESS_ERRORS = ["denied", "unavailable"] as const;

export type IssueState = (typeof ISSUE_STATES)[number];
export type AccessError = (typeof ACCESS_ERRORS)[number];

export interface IssueReadRequest {
  operation: "issue.read";
  number: number;
}

export interface AccessIssue {
  number: number;
  title: string;
  state: IssueState;
}

export type IssueReadAnswer = { ok: true; issue: AccessIssue } | { ok: false; error: AccessError };

export type AccessChannel = (request: IssueReadRequest) => Promise<unknown>;

export class NoAccessChannelError extends Error {}

export function parseIssueNumber(text: string): number | undefined {
  if (!/^[1-9][0-9]{0,9}$/.test(text)) return undefined;
  const number = Number(text);
  return number <= MAX_ISSUE_NUMBER ? number : undefined;
}

export function issueReadRequest(number: number): IssueReadRequest {
  return { operation: "issue.read", number };
}

export function hasExactFields<K extends string>(value: unknown, fields: readonly K[]): value is Record<K, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Reflect.ownKeys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}

export function parseIssueReadRequest(value: unknown): IssueReadRequest | undefined {
  if (!hasExactFields(value, ["operation", "number"]) || value.operation !== "issue.read") return undefined;
  const number = typeof value.number === "number" ? parseIssueNumber(String(value.number)) : undefined;
  return number === undefined ? undefined : issueReadRequest(number);
}

function isTitle(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const length = [...value].length;
  return length >= 1 && length <= MAX_ISSUE_TITLE_LENGTH;
}

const UNAVAILABLE: IssueReadAnswer = { ok: false, error: "unavailable" };

export function parseIssueReadAnswer(answer: unknown, expectedNumber: number): IssueReadAnswer {
  if (hasExactFields(answer, ["ok", "error"])) {
    const error = ACCESS_ERRORS.find((each) => each === answer.error);
    return answer.ok === false && error !== undefined ? { ok: false, error } : UNAVAILABLE;
  }
  if (!hasExactFields(answer, ["ok", "issue"]) || answer.ok !== true) return UNAVAILABLE;
  const { issue } = answer;
  if (!hasExactFields(issue, ["number", "title", "state"])) return UNAVAILABLE;
  const state = ISSUE_STATES.find((each) => each === issue.state);
  if (issue.number !== expectedNumber || !isTitle(issue.title) || state === undefined) return UNAVAILABLE;
  return { ok: true, issue: { number: expectedNumber, title: issue.title, state } };
}

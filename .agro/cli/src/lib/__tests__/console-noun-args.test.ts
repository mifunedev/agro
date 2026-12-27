import { afterEach, describe, expect, it } from "vitest";
import { nounDeps } from "../console-noun-args.js";

const stdinTty = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
const stdoutTty = Object.getOwnPropertyDescriptor(process.stdout, "isTTY");

function setTty(stream: NodeJS.ReadStream | NodeJS.WriteStream, value: boolean): void {
  Object.defineProperty(stream, "isTTY", { value, configurable: true, writable: true });
}

function restore(stream: NodeJS.ReadStream | NodeJS.WriteStream, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor === undefined) delete (stream as { isTTY?: boolean }).isTTY;
  else Object.defineProperty(stream, "isTTY", descriptor);
}

afterEach(() => {
  restore(process.stdin, stdinTty);
  restore(process.stdout, stdoutTty);
});

describe("nounDeps interactive", () => {
  it.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, false],
  ])("with stdin TTY %s and stdout TTY %s is %s", (stdin, stdout, expected) => {
    setTty(process.stdin, stdin);
    setTty(process.stdout, stdout);
    expect(nounDeps().interactive()).toBe(expected);
  });
});

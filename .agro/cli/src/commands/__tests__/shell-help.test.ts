import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { printShellHelp } = await import("../../cli.js");

afterEach(() => {
  vi.restoreAllMocks();
});

function shellHelp(): string {
  const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  printShellHelp("agro");
  return write.mock.calls.map(([chunk]) => String(chunk)).join("");
}

describe("printShellHelp", () => {
  it("names the node user from the agro.node.user label", () => {
    const help = shellHelp();
    expect(help).not.toContain("-u sandbox <container>");
    expect(help).toContain("docker exec -it -u <user> <container> zsh");
    expect(help).toContain("agro.node.user");
  });
});

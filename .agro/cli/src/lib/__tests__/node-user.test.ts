import { describe, expect, it } from "vitest";
import { nodeAccount } from "../node-user.js";

const HEAD = "root:x:0:0:root:/root:/bin/bash\nnobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin\n";
const passwd = (rest: string) => () => `${HEAD}${rest}`;

describe("nodeAccount", () => {
  it.each([
    ["the project root itself", "/home/mifune/harness"],
    ["a project below the home", "/home/mifune/projects/x"],
    ["the home directory", "/home/mifune"],
  ])("finds a remapped node user whose home holds %s", (_kind, projectRoot) => {
    const read = passwd("mifune:x:501:20::/home/mifune:/bin/zsh\n");
    expect(nodeAccount(read, { AGRO_PROJECT_ROOT: projectRoot })).toEqual({ name: "mifune", home: "/home/mifune" });
  });

  it("takes the longest home that holds the project root", () => {
    const read = passwd("data:x:900:900::/srv:/bin/sh\nmifune:x:501:20::/srv/mifune:/bin/zsh\nsandbox:x:1000:1000::/home/sandbox:/bin/zsh\n");
    expect(nodeAccount(read, { AGRO_PROJECT_ROOT: "/srv/mifune/harness" })?.name).toBe("mifune");
  });

  it("matches a home only at a path boundary", () => {
    const read = passwd("mifune:x:501:20::/home/mifune:/bin/zsh\nsandbox:x:1000:1000::/home/sandbox:/bin/zsh\n");
    expect(nodeAccount(read, { AGRO_PROJECT_ROOT: "/home/mifunex/harness" })?.name).toBe("sandbox");
  });

  it("takes the uid 1000 account when no home holds the project root", () => {
    const read = passwd("other:x:1001:1001::/opt/other:/bin/sh\nmifune:x:1000:1000::/home/mifune:/bin/zsh\n");
    expect(nodeAccount(read, { AGRO_PROJECT_ROOT: "/home/ghost/harness" })?.name).toBe("mifune");
    expect(nodeAccount(read, {})?.name).toBe("mifune");
  });

  it("takes the first account whose home is /home/<name> when no uid 1000 account exists", () => {
    const read = passwd("other:x:1001:1001::/opt/other:/bin/sh\nmifune:x:501:20::/home/mifune:/bin/zsh\nlater:x:502:20::/home/later:/bin/zsh\n");
    expect(nodeAccount(read, {})).toEqual({ name: "mifune", home: "/home/mifune" });
  });

  it("finds no account when no rule matches or /etc/passwd cannot be read", () => {
    expect(nodeAccount(passwd("other:x:1001:1001::/opt/other:/bin/sh\n"), {})).toBeUndefined();
    expect(nodeAccount(() => {
      throw new Error("EACCES");
    }, {})).toBeUndefined();
  });
});

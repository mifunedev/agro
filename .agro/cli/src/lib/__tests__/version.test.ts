import { describe, expect, it } from "vitest";
import { MIFUNETU_IMAGE, mifunetuImageRef } from "../version.js";

describe("mifunetuImageRef", () => {
  it("tags the mifunetu image with a release version", () => {
    expect(MIFUNETU_IMAGE).toBe("ghcr.io/mifunedev/mifunetu");
    expect(mifunetuImageRef("1.2.3")).toBe("ghcr.io/mifunedev/mifunetu:1.2.3");
    expect(mifunetuImageRef("1.2.3-rc.1")).toBe("ghcr.io/mifunedev/mifunetu:1.2.3-rc.1");
  });

  it("rejects a version that is not a release", () => {
    expect(() => mifunetuImageRef("0.0.0-dev")).toThrow(
      "ghcr.io/mifunedev/mifunetu has no image for CLI version 0.0.0-dev",
    );
    expect(() => mifunetuImageRef("v1.2.3")).toThrow(/no image for CLI version v1\.2\.3/);
  });

  it("does not point at agro run in its error", () => {
    expect(() => mifunetuImageRef("dev")).toThrow(expect.objectContaining({ message: expect.not.stringMatching(/agro run|run\.microvm\.image|--image/) }));
  });
});

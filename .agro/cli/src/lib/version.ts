declare const __AGRO_VERSION__: string;

export const AGRO_VERSION: string = typeof __AGRO_VERSION__ === "string" ? __AGRO_VERSION__ : "0.0.0-dev";

const OFFICIAL_IMAGE = "ghcr.io/mifunedev/agro";
const RELEASE_VERSION = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z][a-z0-9]*\.[0-9]+)?$/;

export function parseReleaseVersion(value: string): string | undefined {
  const bare = value.startsWith("v") ? value.slice(1) : value;
  return RELEASE_VERSION.test(bare) ? bare : undefined;
}

export function officialImageRef(version: string): string {
  return `${OFFICIAL_IMAGE}:${RELEASE_VERSION.test(version) ? version : "latest"}`;
}

export const MIFUNETU_IMAGE = "ghcr.io/mifunedev/mifunetu";

export function mifunetuImageRef(version: string): string {
  if (parseReleaseVersion(version) !== version) {
    throw new Error(`${MIFUNETU_IMAGE} has no image for CLI version ${version}`);
  }
  return `${MIFUNETU_IMAGE}:${version}`;
}

const LOOPBACK_HOST = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/;
const unguardedFetch = globalThis.fetch;

function remoteHost(input) {
  const address = input instanceof Request ? input.url : String(input);
  if (!URL.canParse(address)) return undefined;
  const { protocol, hostname } = new URL(address);
  if (protocol !== "http:" && protocol !== "https:") return undefined;
  return LOOPBACK_HOST.test(hostname) ? undefined : hostname;
}

globalThis.fetch = async function guardedFetch(input, init) {
  const host = remoteHost(input);
  if (host !== undefined) throw new Error(`agro vitest guard: unstubbed request to ${host}`);
  return unguardedFetch(input, init);
};

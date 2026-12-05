import egressPolicy from "agro-asset:.devcontainer/egress-policy.yaml";
import type { AgroConfig } from "./agro-config.js";

export function policyHosts(policyText: string): string[] {
  const marker = "network_policies:";
  const start = policyText.indexOf(marker);
  const section = start === -1 ? "" : policyText.slice(start);
  const hosts = new Set<string>();
  for (const match of section.matchAll(/^\s*-\s*host:\s*(\S+)/gm)) hosts.add(match[1]);
  return [...hosts];
}

export function egressAllowHosts(config: AgroConfig): string[] {
  const hosts = new Set<string>(policyHosts(egressPolicy));
  for (const host of config.access?.egressAllow ?? []) hosts.add(host);
  return [...hosts].sort();
}

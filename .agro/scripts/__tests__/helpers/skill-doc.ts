export const referenceSections = ["Choose when", "Prerequisites", "Execute", "Verify", "Cleanup", "Failure remedies"];

export interface SkillDescription {
  frontmatter: string;
  name: string;
  description: string;
  flat: string;
}

export function localLinks(markdown: string): string[] {
  return [...markdown.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^[a-z]+:/i.test(target));
}

export function sectionHeadings(markdown: string): string[] {
  return [...markdown.matchAll(/^## (.+)$/gm)].map((match) => match[1]).filter((heading) => heading !== "Contents");
}

export function skillDescription(entrypoint: string): SkillDescription {
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(entrypoint)?.[1];
  if (frontmatter === undefined) throw new Error("SKILL.md has no frontmatter");
  const name = /^name: (.+)$/m.exec(frontmatter)?.[1] ?? "";
  const description = /^description: \|\n((?:  .*(?:\n|$))+)/m.exec(frontmatter)?.[1].trim() ?? "";
  return { frontmatter, name, description, flat: description.replace(/\s+/g, " ") };
}

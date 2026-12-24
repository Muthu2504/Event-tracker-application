/** Our name in a site's robots.txt. */
export const AGENT = 'PinnedLinkReader';

interface Group { agents: string[]; rules: { allow: boolean; path: string }[] }

function groupsOf(text: string): Group[] {
  const groups: Group[] = [];
  let open: Group | null = null; // still collecting names
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const line = raw.split('#', 1)[0];
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (!open) groups.push((open = { agents: [], rules: [] }));
      open.agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      open = null;
      if (value) groups.at(-1)?.rules.push({ allow: key === 'allow', path: value });
    }
  }
  return groups;
}

/** "*" stands for anything and a "$" at the end for the end of the path. */
function matches(pattern: string, path: string): boolean {
  const whole = pattern.endsWith('$');
  const parts = (whole ? pattern.slice(0, -1) : pattern).split('*');
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (const part of parts.slice(1, -1)) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  if (parts.length === 1) return !whole || path.length === at;
  const last = parts[parts.length - 1];
  return whole ? path.length - last.length >= at && path.endsWith(last) : path.indexOf(last, at) >= 0;
}

/** Whether a site's robots.txt lets us read this path (RFC 9309: the longest rule wins, and Allow wins a tie). */
export function mayRead(robots: string, path: string): boolean {
  const groups = groupsOf(robots);
  const mine = groups.filter((g) => g.agents.includes(AGENT.toLowerCase()));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  const best = rules
    .filter((r) => matches(r.path, path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return !best || best.allow;
}

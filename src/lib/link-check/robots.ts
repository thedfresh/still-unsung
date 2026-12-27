/** The robots rules of one site, as far as the link check needs them (HSA-657). */
export interface RobotsRules {
  /** Path patterns, with the longest match winning. `allow` beats `disallow` on a tie. */
  rules: { allow: boolean; pattern: string }[];
  /** The seconds the site asks us to wait between requests, or null. */
  crawlDelay: number | null;
}

export const NO_RULES: RobotsRules = { rules: [], crawlDelay: null };

/**
 * Read a robots.txt for the named client. The group of the client's own name wins over the
 * group "*". An empty or unreadable text gives no rules.
 */
export function parseRobots(text: string, agent: string): RobotsRules {
  const own = agent.toLowerCase();
  const groups: { agents: string[]; rules: RobotsRules }[] = [];
  let current: { agents: string[]; rules: RobotsRules } | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: { rules: [], crawlDelay: null } };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "allow" || field === "disallow") {
      // An empty "Disallow:" allows everything: it adds no rule.
      if (value) current.rules.rules.push({ allow: field === "allow", pattern: value });
    } else if (field === "crawl-delay") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) current.rules.crawlDelay = seconds;
    }
  }
  const named = groups.filter((group) => group.agents.some((name) => name !== "*" && own.includes(name)));
  const chosen = named.length > 0 ? named : groups.filter((group) => group.agents.includes("*"));
  return {
    rules: chosen.flatMap((group) => group.rules.rules),
    crawlDelay: chosen.map((group) => group.rules.crawlDelay).find((delay) => delay !== null) ?? null,
  };
}

/** A robots pattern as an expression: `*` is any text, and a final `$` ends the path. */
function toExpression(pattern: string): RegExp {
  const ends = pattern.endsWith("$");
  const body = (ends ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${body}${ends ? "$" : ""}`);
}

/** True when the rules allow the client to ask for this path (with its query). */
export function isAllowed(robots: RobotsRules, pathAndQuery: string): boolean {
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of robots.rules) {
    if (!toExpression(rule.pattern).test(pathAndQuery)) continue;
    const length = rule.pattern.length;
    if (!best || length > best.length || (length === best.length && rule.allow)) best = { allow: rule.allow, length };
  }
  return best ? best.allow : true;
}

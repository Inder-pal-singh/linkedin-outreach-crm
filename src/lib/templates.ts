// Shared server/client helpers for {{Variable}} placeholders in opening messages.

const VAR_RX = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g;

/** Unique variable names in order of first appearance. */
export function extractVariables(body: string): string[] {
  const seen: string[] = [];
  for (const m of body.matchAll(VAR_RX)) {
    const name = m[1].trim();
    if (name && !seen.some((s) => s.toLowerCase() === name.toLowerCase())) seen.push(name);
  }
  return seen;
}

/** Replace placeholders with values (matched case-insensitively). Unfilled ones are left as-is. */
export function fillTemplate(body: string, values: Record<string, string>): string {
  const lower = new Map(Object.entries(values).map(([k, v]) => [k.toLowerCase(), v]));
  return body.replace(VAR_RX, (whole, name: string) => {
    const v = lower.get(name.trim().toLowerCase());
    return v && v.trim() ? v.trim() : whole;
  });
}

/** Split body into text and variable parts, for highlighting. */
export function tokenize(body: string): { text: string; variable?: string }[] {
  const out: { text: string; variable?: string }[] = [];
  let last = 0;
  for (const m of body.matchAll(VAR_RX)) {
    if (m.index! > last) out.push({ text: body.slice(last, m.index) });
    out.push({ text: m[0], variable: m[1].trim() });
    last = m.index! + m[0].length;
  }
  if (last < body.length) out.push({ text: body.slice(last) });
  return out;
}

/** Best-guess lead fields from filled variables (used by "Copy & add lead"). */
export function leadHintsFromValues(values: Record<string, string>) {
  const get = (...keys: string[]) => {
    for (const [k, v] of Object.entries(values)) {
      const key = k.toLowerCase().replace(/[^a-z]/g, "");
      if (keys.includes(key) && v.trim()) return v.trim();
    }
    return undefined;
  };
  return {
    name: get("fullname", "name", "firstname", "first"),
    company: get("company", "companyname", "brand", "brokerage", "business", "firm"),
    region: get("city", "country", "region", "location"),
  };
}

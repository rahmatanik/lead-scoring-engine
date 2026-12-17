export type Operator = "eq" | "neq" | "in" | "contains" | "gt" | "gte" | "lt" | "lte" | "exists" | "regex" | "withinDays" | "olderThanDays";

export interface Condition { field: string; op: Operator; value?: unknown }

export interface Rule {
  id: string;
  /** All conditions must match (use `any` for OR). */
  when?: Condition[];
  any?: Condition[];
  points: number;
  /** Count the rule once per item in an array field (e.g. page_views), capped by maxTimes. */
  perItem?: string;
  maxTimes?: number;
  category?: "fit" | "engagement" | "negative" | string;
}

export interface Model {
  rules: Rule[];
  /** Score thresholds, highest first, e.g. { A: 80, B: 50, C: 20 }. Below lowest = "D". */
  grades?: Record<string, number>;
  /** Engagement points lose half their value every N days since `lastActivityField`. */
  halfLifeDays?: number;
  lastActivityField?: string;
  /** Clamp final score into [0, max]. */
  max?: number;
}

export interface ScoreResult {
  score: number;
  grade: string;
  breakdown: { rule: string; points: number; category?: string }[];
  byCategory: Record<string, number>;
}

/** Read nested values with dot paths: "company.size". */
export function get(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

const DAY = 86_400_000;

function toTime(v: unknown): number {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return v;
  if (typeof v === "string") return Date.parse(v);
  return NaN;
}

export function matches(lead: unknown, c: Condition, now: number): boolean {
  const v = get(lead, c.field);
  switch (c.op) {
    case "exists": return v !== undefined && v !== null && v !== "" && c.value !== false;
    case "eq": return String(v).toLowerCase() === String(c.value).toLowerCase();
    case "neq": return String(v).toLowerCase() !== String(c.value).toLowerCase();
    case "in": return Array.isArray(c.value) && c.value.map((x) => String(x).toLowerCase()).includes(String(v).toLowerCase());
    case "contains":
      if (Array.isArray(v)) return v.map((x) => String(x).toLowerCase()).includes(String(c.value).toLowerCase());
      return typeof v === "string" && v.toLowerCase().includes(String(c.value).toLowerCase());
    case "gt": return Number(v) > Number(c.value);
    case "gte": return Number(v) >= Number(c.value);
    case "lt": return Number(v) < Number(c.value);
    case "lte": return Number(v) <= Number(c.value);
    case "regex": return typeof v === "string" && new RegExp(String(c.value), "i").test(v);
    case "withinDays": { const t = toTime(v); return Number.isFinite(t) && now - t <= Number(c.value) * DAY; }
    case "olderThanDays": { const t = toTime(v); return Number.isFinite(t) && now - t > Number(c.value) * DAY; }
    default: throw new Error(`Unknown operator ${(c as Condition).op}`);
  }
}

function ruleApplies(lead: unknown, r: Rule, now: number): boolean {
  const all = (r.when ?? []).every((c) => matches(lead, c, now));
  const any = !r.any || r.any.some((c) => matches(lead, c, now));
  return all && any;
}

export function score(lead: unknown, model: Model, now: number = Date.now()): ScoreResult {
  const breakdown: ScoreResult["breakdown"] = [];
  let decay = 1;
  if (model.halfLifeDays && model.lastActivityField) {
    const t = toTime(get(lead, model.lastActivityField));
    if (Number.isFinite(t)) decay = Math.pow(0.5, Math.max(0, now - t) / DAY / model.halfLifeDays);
  }
  for (const r of model.rules) {
    let pts = 0;
    if (r.perItem) {
      const items = get(lead, r.perItem);
      if (Array.isArray(items)) {
        const hits = items.filter((item) => ruleApplies(item, r, now)).length;
        pts = Math.min(hits, r.maxTimes ?? Infinity) * r.points;
      }
    } else if (ruleApplies(lead, r, now)) pts = r.points;
    if (pts !== 0) {
      if (r.category === "engagement") pts *= decay;
      breakdown.push({ rule: r.id, points: Math.round(pts * 10) / 10, category: r.category });
    }
  }
  const raw = breakdown.reduce((s, b) => s + b.points, 0);
  const total = Math.round(Math.max(0, Math.min(model.max ?? Infinity, raw)));
  const grades = Object.entries(model.grades ?? { A: 80, B: 50, C: 20 }).sort((a, b) => b[1] - a[1]);
  const grade = grades.find(([, min]) => total >= min)?.[0] ?? "D";
  const byCategory: Record<string, number> = {};
  for (const b of breakdown) byCategory[b.category ?? "other"] = (byCategory[b.category ?? "other"] ?? 0) + b.points;
  return { score: total, grade, breakdown, byCategory };
}

/** Score many leads and return them sorted (hottest first). */
export function rank<T>(leads: T[], model: Model, now: number = Date.now()): (T & { _score: ScoreResult })[] {
  return leads.map((l) => ({ ...l, _score: score(l, model, now) })).sort((a, b) => b._score.score - a._score.score);
}

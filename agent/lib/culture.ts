// The culture year ledger: Steven and Amy's culture outings, tallied against a
// yearly budget and event goal. A culture year runs December through November
// and is named for the year it ends in (Dec 2026–Nov 2027 is "2027").
//
// Deliberately scrappy: one Redis hash per culture year, event id → JSON. The
// raw data is readable in the Upstash console if Puar ever gets it wrong.
import { getRedis } from "./redis.js";

// Combined household goals. Made-up numbers that will change (hopefully up);
// edit here.
export const BUDGET_GOAL = 3000;
export const EVENTS_GOAL = 24;

export interface CultureEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  venue?: string;
  cost: number; // combined, for both of them, in dollars
  note?: string;
  loggedAt: string; // ISO timestamp
}

export interface CultureTally {
  year: string;
  label: string;
  events: CultureEvent[];
  eventCount: number;
  spent: number;
  eventsGoal: number;
  budgetGoal: number;
  // Where they'd be by today if they spread both goals evenly over the year.
  onPace: { events: number; spent: number; percentOfYear: number };
}

const NY_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayInNY(): string {
  return NY_DATE.format(new Date());
}

// "2026-12-05" → "2027"; "2027-03-10" → "2027".
export function cultureYearOf(date: string): string {
  const [y, m] = date.split("-").map(Number);
  return String(m === 12 ? y + 1 : y);
}

function yearLabel(year: string): string {
  return `Dec ${Number(year) - 1}–Nov ${year}`;
}

const keyFor = (year: string) => `puar:culture:${year}`;

export function requireRedis() {
  const r = getRedis();
  if (!r) {
    throw new Error(
      "Culture tracking needs Redis (UPSTASH_REDIS_REST_URL/TOKEN), which isn't configured.",
    );
  }
  return r;
}

// @upstash/redis auto-parses JSON values, so a value may already be an object.
export function parseJson<T>(value: unknown): T | null {
  if (value && typeof value === "object") return value as T;
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export async function logEvent(
  input: Omit<CultureEvent, "id" | "loggedAt">,
): Promise<CultureEvent> {
  const r = requireRedis();
  const event: CultureEvent = {
    ...input,
    id: Math.random().toString(36).slice(2, 8),
    loggedAt: new Date().toISOString(),
  };
  await r.hset(keyFor(cultureYearOf(event.date)), { [event.id]: JSON.stringify(event) });
  return event;
}

export async function removeEvent(id: string, year: string): Promise<boolean> {
  const r = requireRedis();
  return (await r.hdel(keyFor(year), id)) > 0;
}

export async function listEvents(year: string): Promise<CultureEvent[]> {
  const r = requireRedis();
  const raw = (await r.hgetall<Record<string, unknown>>(keyFor(year))) ?? {};
  return Object.values(raw)
    .map((v) => parseJson<CultureEvent>(v))
    .filter((e): e is CultureEvent => e !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Fraction of the culture year elapsed as of `today` (inclusive of today).
function fractionOfYear(year: string, today: string): number {
  const start = Date.UTC(Number(year) - 1, 11, 1);
  const end = Date.UTC(Number(year), 11, 1);
  const [y, m, d] = today.split("-").map(Number);
  const now = Date.UTC(y, m - 1, d) + 24 * 60 * 60 * 1000;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

export async function tally(year = cultureYearOf(todayInNY())): Promise<CultureTally> {
  const events = await listEvents(year);
  const today = todayInNY();
  // A past year is fully elapsed; the current year is measured to today.
  const fraction = cultureYearOf(today) === year ? fractionOfYear(year, today) : 1;
  return {
    year,
    label: yearLabel(year),
    events,
    eventCount: events.length,
    spent: events.reduce((sum, e) => sum + e.cost, 0),
    eventsGoal: EVENTS_GOAL,
    budgetGoal: BUDGET_GOAL,
    onPace: {
      events: Math.round(EVENTS_GOAL * fraction * 10) / 10,
      spent: Math.round(BUDGET_GOAL * fraction),
      percentOfYear: Math.round(fraction * 100),
    },
  };
}

// One-line summary for Puar's context each turn.
export function summarize(t: CultureTally): string {
  return (
    `Culture year ${t.label}: ${t.eventCount}/${t.eventsGoal} events, ` +
    `$${t.spent}/$${t.budgetGoal} spent. ${t.onPace.percentOfYear}% of the year ` +
    `is gone; an even pace would be about ${t.onPace.events} events and $${t.onPace.spent} by now.`
  );
}

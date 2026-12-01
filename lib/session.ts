const TZ = "America/New_York";

const WEEKDAY: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

type EtWall = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

function etWall(date: Date): EtWall {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: WEEKDAY[get("weekday")] ?? 0,
  };
}

/** UTC Date for a wall-clock time in America/New_York */
function etToUtc(year: number, month: number, day: number, hour: number, minute = 0, second = 0) {
  let utc = Date.UTC(year, month - 1, day, hour, minute, second);
  for (let i = 0; i < 4; i++) {
    const wall = etWall(new Date(utc));
    const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
    const target = Date.UTC(year, month - 1, day, hour, minute, second);
    utc += target - asUtc;
  }
  return new Date(utc);
}

/** Next Friday 4:00 PM America/New_York (market / Chainlink close). */
export function nextFridayClose(now = new Date()) {
  const wall = etWall(now);
  let addDays = (5 - wall.weekday + 7) % 7;
  const fridayCloseToday = etToUtc(wall.year, wall.month, wall.day, 16);
  if (addDays === 0 && now.getTime() >= fridayCloseToday.getTime()) addDays = 7;

  const probe = new Date(Date.UTC(wall.year, wall.month - 1, wall.day + addDays));
  return etToUtc(probe.getUTCFullYear(), probe.getUTCMonth() + 1, probe.getUTCDate(), 16);
}

/** Monday of the cash week that settles at the next Friday close (ET calendar). */
export function cashWeekMonday(now = new Date()) {
  const friday = nextFridayClose(now);
  const fri = etWall(friday);
  const noonFriday = etToUtc(fri.year, fri.month, fri.day, 12);
  const mondayProbe = new Date(noonFriday.getTime() - 4 * 24 * 60 * 60 * 1000);
  const mon = etWall(mondayProbe);
  return { year: mon.year, month: mon.month, day: mon.day };
}

/** ET calendar Y-M-D for a UTC instant. */
export function etCalendarDay(date: Date) {
  const wall = etWall(date);
  return { year: wall.year, month: wall.month, day: wall.day };
}

export function formatCloseCountdown(ms: number) {
  if (ms <= 0) return "0:00:00";
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const clock = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return days > 0 ? `${days}d ${clock}` : clock;
}

export interface CalendarAge {
  years: number;
  months: number;
  days: number;
  totalMonths: number;
  totalWeeks: number;
  remainingDaysAfterWeeks: number;
  totalDays: number;
  totalHours: number;
  totalMinutes: number;
  totalSeconds: number;
  leapDaysLived: number;
  leapYearsList: number[];
}

export interface NextBirthdayInfo {
  nextDate: string; // YYYY-MM-DD
  dayOfWeek: string;
  turningAge: number;
  monthsRemaining: number;
  daysRemainingAfterMonths: number;
  totalDaysRemaining: number;
  isBirthdayToday: boolean;
  progressPercent: number; // 0..100 through current age year
  leapNote?: string;
}

export interface AgeMilestone {
  id: string;
  label: string;
  category: "days" | "hours" | "seconds" | "birthday";
  date: string; // YYYY-MM-DD
  reached: boolean;
  daysDelta: number; // negative if past, positive if future, 0 if today
}

export interface BirthFacts {
  dayOfWeekBorn: string;
  westernZodiac: string;
  chineseZodiac: string;
  generationLabel: string;
  isLeapYearBorn: boolean;
  dayOfYearBorn: number;
  quarterBorn: number;
}

export interface TwoPersonComparison {
  olderPerson: "A" | "B" | "same";
  gap: CalendarAge;
  ageRatioAtTarget: number | null; // older / younger
  twiceAsOldDate: string | null; // date when older was/is 2x younger's age
  twiceAsOldAgeYounger: number | null;
}

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const CHINESE_ANIMALS = [
  "Monkey",
  "Rooster",
  "Dog",
  "Pig",
  "Rat",
  "Ox",
  "Tiger",
  "Rabbit",
  "Dragon",
  "Snake",
  "Horse",
  "Goat",
];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function parseIsoDateParts(
  iso: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const maxDay = daysInMonth(year, month);
  if (day > maxDay) return null;
  return { year, month, day };
}

export function formatIsoDateParts(
  year: number,
  month: number,
  day: number,
): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function toUtcMidnightMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day);
}

export function formatReadableDate(iso: string): string {
  const parts = parseIsoDateParts(iso);
  if (!parts) return iso;
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
    weekday: "short",
  }).format(d);
}

export function todayIsoDate(): string {
  const now = new Date();
  return formatIsoDateParts(
    now.getFullYear(),
    now.getMonth() + 1,
    now.getDate(),
  );
}

export function currentTimeString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
}

/**
 * Clamp a year/month/day when advancing by months (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
function addMonthsClamped(
  year: number,
  month: number,
  day: number,
  monthsToAdd: number,
): { year: number; month: number; day: number } {
  const zeroMonth = year * 12 + (month - 1) + monthsToAdd;
  const nextYear = Math.floor(zeroMonth / 12);
  const nextMonth = (((zeroMonth % 12) + 12) % 12) + 1;
  const nextDay = Math.min(day, daysInMonth(nextYear, nextMonth));
  return { year: nextYear, month: nextMonth, day: nextDay };
}

function compareDateParts(
  a: { year: number; month: number; day: number },
  b: { year: number; month: number; day: number },
): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

export function countLeapDaysBetween(
  startIso: string,
  endIso: string,
): { count: number; years: number[] } {
  const s = parseIsoDateParts(startIso);
  const e = parseIsoDateParts(endIso);
  if (!s || !e || compareDateParts(s, e) > 0) return { count: 0, years: [] };

  const years: number[] = [];
  for (let y = s.year; y <= e.year; y++) {
    if (!isLeapYear(y)) continue;
    const feb29 = { year: y, month: 2, day: 29 };
    // Count Feb 29 if start <= Feb 29 <= end (strictly after birth day if born on Feb 29?
    // Usually "leap days lived through" counts Feb 29 falling strictly after start or on/before end)
    if (
      compareDateParts(s, feb29) < 0 &&
      compareDateParts(feb29, e) <= 0
    ) {
      years.push(y);
    }
  }
  return { count: years.length, years };
}

export function parseTimeSeconds(timeStr: string): number {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
  if (!match) return 0;
  const h = Math.min(23, Number(match[1]));
  const m = Math.min(59, Number(match[2]));
  const s = Math.min(59, Number(match[3] ?? "0"));
  return h * 3600 + m * 60 + s;
}

/**
 * Compute exact chronological calendar age and elapsed time metrics.
 * Returns null if birthDate is after targetDate or inputs are invalid.
 */
export function calculateCalendarAge(
  birthIso: string,
  targetIso: string,
  birthTimeStr = "00:00:00",
  targetTimeStr = "00:00:00",
): CalendarAge | null {
  const birth = parseIsoDateParts(birthIso);
  const target = parseIsoDateParts(targetIso);
  if (!birth || !target) return null;

  const cmp = compareDateParts(birth, target);
  if (cmp > 0) return null;

  const birthSecOffset = parseTimeSeconds(birthTimeStr);
  const targetSecOffset = parseTimeSeconds(targetTimeStr);
  if (cmp === 0 && targetSecOffset < birthSecOffset) {
    return null;
  }

  let totalMonths =
    (target.year - birth.year) * 12 + (target.month - birth.month);
  let anchor = addMonthsClamped(birth.year, birth.month, birth.day, totalMonths);

  if (compareDateParts(anchor, target) > 0) {
    totalMonths -= 1;
    anchor = addMonthsClamped(birth.year, birth.month, birth.day, totalMonths);
  }

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  const anchorMs = toUtcMidnightMs(anchor.year, anchor.month, anchor.day);
  const targetMs = toUtcMidnightMs(target.year, target.month, target.day);
  const birthMs = toUtcMidnightMs(birth.year, birth.month, birth.day);

  const days = Math.round((targetMs - anchorMs) / 86400000);
  const totalDays = Math.round((targetMs - birthMs) / 86400000);
  const totalWeeks = Math.floor(totalDays / 7);
  const remainingDaysAfterWeeks = totalDays % 7;

  const totalSeconds = Math.max(
    0,
    totalDays * 86400 + (targetSecOffset - birthSecOffset),
  );
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.floor(totalSeconds / 3600);

  const leaps = countLeapDaysBetween(birthIso, targetIso);

  return {
    years,
    months,
    days,
    totalMonths,
    totalWeeks,
    remainingDaysAfterWeeks,
    totalDays,
    totalHours,
    totalMinutes,
    totalSeconds,
    leapDaysLived: leaps.count,
    leapYearsList: leaps.years,
  };
}

/**
 * Resolve birthday date in a given calendar year.
 * For Feb 29 births in non-leap years, `feb29Policy` chooses Feb 28 or Mar 1.
 */
export function birthdayInYear(
  birth: { year: number; month: number; day: number },
  targetYear: number,
  feb29Policy: "mar1" | "feb28" = "mar1",
): { year: number; month: number; day: number } {
  if (birth.month === 2 && birth.day === 29 && !isLeapYear(targetYear)) {
    return feb29Policy === "feb28"
      ? { year: targetYear, month: 2, day: 28 }
      : { year: targetYear, month: 3, day: 1 };
  }
  return { year: targetYear, month: birth.month, day: birth.day };
}

export function calculateNextBirthday(
  birthIso: string,
  targetIso: string,
  feb29Policy: "mar1" | "feb28" = "mar1",
): NextBirthdayInfo | null {
  const birth = parseIsoDateParts(birthIso);
  const target = parseIsoDateParts(targetIso);
  if (!birth || !target || compareDateParts(birth, target) > 0) return null;

  let bdayYear = target.year;
  let candidate = birthdayInYear(birth, bdayYear, feb29Policy);
  if (compareDateParts(candidate, target) < 0) {
    bdayYear += 1;
    candidate = birthdayInYear(birth, bdayYear, feb29Policy);
  }

  const nextIso = formatIsoDateParts(
    candidate.year,
    candidate.month,
    candidate.day,
  );
  const isBirthdayToday = compareDateParts(candidate, target) === 0;
  const turningAge = bdayYear - birth.year;

  const targetMs = toUtcMidnightMs(target.year, target.month, target.day);
  const nextMs = toUtcMidnightMs(
    candidate.year,
    candidate.month,
    candidate.day,
  );
  const totalDaysRemaining = Math.round((nextMs - targetMs) / 86400000);

  // Months + days remaining from target -> candidate
  const countdown = calculateCalendarAge(targetIso, nextIso);
  const monthsRemaining = countdown ? countdown.years * 12 + countdown.months : 0;
  const daysRemainingAfterMonths = countdown ? countdown.days : totalDaysRemaining;

  // Previous birthday for progress bar
  const prevCandidate = isBirthdayToday
    ? candidate
    : birthdayInYear(birth, bdayYear - 1, feb29Policy);
  const prevMs = toUtcMidnightMs(
    prevCandidate.year,
    prevCandidate.month,
    prevCandidate.day,
  );
  const span = Math.max(1, nextMs - prevMs);
  const progressPercent = isBirthdayToday
    ? 100
    : Math.min(100, Math.max(0, ((targetMs - prevMs) / span) * 100));

  const dayOfWeek = WEEKDAYS[new Date(nextMs).getUTCDay()];

  let leapNote: string | undefined;
  if (birth.month === 2 && birth.day === 29) {
    let nextLeapYear = bdayYear;
    while (!isLeapYear(nextLeapYear)) nextLeapYear += 1;
    leapNote = isLeapYear(bdayYear)
      ? `${bdayYear} is a leap year with an actual Feb 29 birthday.`
      : `Born Feb 29 · Non-leap year celebration uses ${feb29Policy === "feb28" ? "Feb 28" : "Mar 1"}. Next actual Feb 29 is ${nextLeapYear}.`;
  }

  return {
    nextDate: nextIso,
    dayOfWeek,
    turningAge,
    monthsRemaining,
    daysRemainingAfterMonths,
    totalDaysRemaining,
    isBirthdayToday,
    progressPercent,
    leapNote,
  };
}

export function getBirthFacts(birthIso: string): BirthFacts | null {
  const parts = parseIsoDateParts(birthIso);
  if (!parts) return null;
  const ms = toUtcMidnightMs(parts.year, parts.month, parts.day);
  const d = new Date(ms);
  const dayOfWeekBorn = WEEKDAYS[d.getUTCDay()];

  const startOfYearMs = toUtcMidnightMs(parts.year, 1, 1);
  const dayOfYearBorn = Math.round((ms - startOfYearMs) / 86400000) + 1;
  const quarterBorn = Math.ceil(parts.month / 3);

  const westernZodiac = getWesternZodiac(parts.month, parts.day);
  const chineseZodiac = CHINESE_ANIMALS[((parts.year % 12) + 12) % 12];
  const generationLabel = getGenerationLabel(parts.year);

  return {
    dayOfWeekBorn,
    westernZodiac,
    chineseZodiac,
    generationLabel,
    isLeapYearBorn: isLeapYear(parts.year),
    dayOfYearBorn,
    quarterBorn,
  };
}

function getWesternZodiac(month: number, day: number): string {
  const signs: [number, number, string][] = [
    [1, 19, "Capricorn"],
    [2, 18, "Aquarius"],
    [3, 20, "Pisces"],
    [4, 19, "Aries"],
    [5, 20, "Taurus"],
    [6, 20, "Gemini"],
    [7, 22, "Cancer"],
    [8, 22, "Leo"],
    [9, 22, "Virgo"],
    [10, 22, "Libra"],
    [11, 21, "Scorpio"],
    [12, 21, "Sagittarius"],
    [12, 31, "Capricorn"],
  ];
  for (const [m, d, name] of signs) {
    if (month < m || (month === m && day <= d)) return name;
  }
  return "Capricorn";
}

function getGenerationLabel(year: number): string {
  if (year >= 2025) return "Generation Beta (2025+)";
  if (year >= 2013) return "Generation Alpha (2013–2024)";
  if (year >= 1997) return "Generation Z (1997–2012)";
  if (year >= 1981) return "Millennial (1981–1996)";
  if (year >= 1965) return "Generation X (1965–1980)";
  if (year >= 1946) return "Baby Boomer (1946–1964)";
  if (year >= 1928) return "Silent Generation (1928–1945)";
  return "Greatest Generation (Pre-1928)";
}

export function addDaysToIso(iso: string, daysToAdd: number): string | null {
  const parts = parseIsoDateParts(iso);
  if (!parts) return null;
  const ms = toUtcMidnightMs(parts.year, parts.month, parts.day) + daysToAdd * 86400000;
  const d = new Date(ms);
  return formatIsoDateParts(
    d.getUTCFullYear(),
    d.getUTCMonth() + 1,
    d.getUTCDate(),
  );
}

export function calculateMilestones(
  birthIso: string,
  targetIso: string,
): AgeMilestone[] {
  const birth = parseIsoDateParts(birthIso);
  const target = parseIsoDateParts(targetIso);
  if (!birth || !target) return [];

  const birthMs = toUtcMidnightMs(birth.year, birth.month, birth.day);
  const targetMs = toUtcMidnightMs(target.year, target.month, target.day);

  const defs: {
    id: string;
    label: string;
    category: AgeMilestone["category"];
    daysOffset?: number;
    yearsOffset?: number;
  }[] = [
    { id: "d1000", label: "1,000 days alive", category: "days", daysOffset: 1000 },
    { id: "d5000", label: "5,000 days alive", category: "days", daysOffset: 5000 },
    { id: "d10000", label: "10,000 days alive", category: "days", daysOffset: 10000 },
    { id: "d15000", label: "15,000 days alive", category: "days", daysOffset: 15000 },
    { id: "d20000", label: "20,000 days alive", category: "days", daysOffset: 20000 },
    { id: "d25000", label: "25,000 days alive", category: "days", daysOffset: 25000 },
    { id: "d30000", label: "30,000 days alive", category: "days", daysOffset: 30000 },
    {
      id: "h100k",
      label: "100,000 hours alive",
      category: "hours",
      daysOffset: Math.round(100000 / 24),
    },
    {
      id: "h250k",
      label: "250,000 hours alive",
      category: "hours",
      daysOffset: Math.round(250000 / 24),
    },
    {
      id: "h500k",
      label: "500,000 hours alive",
      category: "hours",
      daysOffset: Math.round(500000 / 24),
    },
    {
      id: "s1b",
      label: "1 billion seconds (1 Gs)",
      category: "seconds",
      daysOffset: Math.floor(1_000_000_000 / 86400),
    },
    {
      id: "s2b",
      label: "2 billion seconds (2 Gs)",
      category: "seconds",
      daysOffset: Math.floor(2_000_000_000 / 86400),
    },
    { id: "y18", label: "18th birthday", category: "birthday", yearsOffset: 18 },
    { id: "y21", label: "21st birthday", category: "birthday", yearsOffset: 21 },
    { id: "y30", label: "30th birthday", category: "birthday", yearsOffset: 30 },
    { id: "y40", label: "40th birthday", category: "birthday", yearsOffset: 40 },
    { id: "y50", label: "50th birthday", category: "birthday", yearsOffset: 50 },
    { id: "y65", label: "65th birthday", category: "birthday", yearsOffset: 65 },
  ];

  return defs
    .map((def) => {
      let milestoneIso: string | null = null;
      if (def.daysOffset !== undefined) {
        milestoneIso = addDaysToIso(birthIso, def.daysOffset);
      } else if (def.yearsOffset !== undefined) {
        const bday = birthdayInYear(birth, birth.year + def.yearsOffset, "mar1");
        milestoneIso = formatIsoDateParts(bday.year, bday.month, bday.day);
      }
      if (!milestoneIso) return null;
      const mParts = parseIsoDateParts(milestoneIso);
      if (!mParts) return null;
      const mMs = toUtcMidnightMs(mParts.year, mParts.month, mParts.day);
      const daysDelta = Math.round((mMs - targetMs) / 86400000);
      return {
        id: def.id,
        label: def.label,
        category: def.category,
        date: milestoneIso,
        reached: mMs <= targetMs && birthMs <= mMs,
        daysDelta,
      } satisfies AgeMilestone;
    })
    .filter((item): item is AgeMilestone => item !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function compareTwoPeople(
  dobA: string,
  dobB: string,
  asOfIso: string,
): TwoPersonComparison | null {
  const a = parseIsoDateParts(dobA);
  const b = parseIsoDateParts(dobB);
  const t = parseIsoDateParts(asOfIso);
  if (!a || !b || !t) return null;

  const cmp = compareDateParts(a, b);
  const olderPerson: TwoPersonComparison["olderPerson"] =
    cmp < 0 ? "A" : cmp > 0 ? "B" : "same";

  const earlierIso = cmp <= 0 ? dobA : dobB;
  const laterIso = cmp <= 0 ? dobB : dobA;
  const gap = calculateCalendarAge(earlierIso, laterIso);
  if (!gap) return null;

  const ageEarlier = calculateCalendarAge(earlierIso, asOfIso);
  const ageLater = calculateCalendarAge(laterIso, asOfIso);

  let ageRatioAtTarget: number | null = null;
  if (ageEarlier && ageLater && ageLater.totalDays > 0) {
    ageRatioAtTarget = ageEarlier.totalDays / ageLater.totalDays;
  }

  // Older person is twice as old when younger person's age == gap.totalDays!
  let twiceAsOldDate: string | null = null;
  let twiceAsOldAgeYounger: number | null = null;
  if (olderPerson !== "same" && gap.totalDays > 0) {
    twiceAsOldDate = addDaysToIso(laterIso, gap.totalDays);
    twiceAsOldAgeYounger = gap.totalDays / 365.2425;
  }

  return {
    olderPerson,
    gap,
    ageRatioAtTarget,
    twiceAsOldDate,
    twiceAsOldAgeYounger,
  };
}

export interface TargetAgeResult {
  date: string;
  dayOfWeek: string;
  daysFromToday: number;
}

export function findTargetAgeDate(
  birthIso: string,
  amount: number,
  unit: "years" | "months" | "weeks" | "days" | "hours" | "seconds",
  referenceIso: string = todayIsoDate(),
): TargetAgeResult | null {
  const birth = parseIsoDateParts(birthIso);
  const ref = parseIsoDateParts(referenceIso);
  if (!birth || !ref || !Number.isFinite(amount) || amount < 0) return null;

  let targetIso: string | null = null;
  if (unit === "years") {
    const wholeYears = Math.floor(amount);
    const fracDays = Math.round((amount - wholeYears) * 365.2425);
    const bday = birthdayInYear(birth, birth.year + wholeYears, "mar1");
    const baseIso = formatIsoDateParts(bday.year, bday.month, bday.day);
    targetIso = fracDays > 0 ? addDaysToIso(baseIso, fracDays) : baseIso;
  } else if (unit === "months") {
    const wholeMonths = Math.floor(amount);
    const fracDays = Math.round((amount - wholeMonths) * 30.436875);
    const shifted = addMonthsClamped(
      birth.year,
      birth.month,
      birth.day,
      wholeMonths,
    );
    const baseIso = formatIsoDateParts(shifted.year, shifted.month, shifted.day);
    targetIso = fracDays > 0 ? addDaysToIso(baseIso, fracDays) : baseIso;
  } else if (unit === "weeks") {
    targetIso = addDaysToIso(birthIso, Math.round(amount * 7));
  } else if (unit === "days") {
    targetIso = addDaysToIso(birthIso, Math.round(amount));
  } else if (unit === "hours") {
    targetIso = addDaysToIso(birthIso, Math.floor(amount / 24));
  } else if (unit === "seconds") {
    targetIso = addDaysToIso(birthIso, Math.floor(amount / 86400));
  }

  if (!targetIso) return null;
  const tParts = parseIsoDateParts(targetIso);
  if (!tParts) return null;

  const tMs = toUtcMidnightMs(tParts.year, tParts.month, tParts.day);
  const refMs = toUtcMidnightMs(ref.year, ref.month, ref.day);
  return {
    date: targetIso,
    dayOfWeek: WEEKDAYS[new Date(tMs).getUTCDay()],
    daysFromToday: Math.round((tMs - refMs) / 86400000),
  };
}

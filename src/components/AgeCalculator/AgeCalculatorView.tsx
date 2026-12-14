import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Calendar,
  CalendarClock,
  Check,
  Clock,
  Copy,
  Target,
  Users,
} from "lucide-react";
import ToolHeader from "../Workspace/ToolHeader";
import AdvancedSection from "../Workspace/AdvancedSection";
import { useToolActive } from "../Workspace/ToolActivity";
import {
  calculateCalendarAge,
  calculateMilestones,
  calculateNextBirthday,
  compareTwoPeople,
  currentTimeString,
  findTargetAgeDate,
  formatReadableDate,
  getBirthFacts,
  parseIsoDateParts,
  todayIsoDate,
} from "./ageUtils";
import "./age-calculator.css";

type AgeMode = "chronological" | "compare" | "target";
type MilestoneFilter = "all" | "days" | "time" | "birthday";

const SAMPLE_DATES = [
  { id: "sample_adult", label: "Example: May 20, 1995", dob: "1995-05-20", time: "09:30" },
  { id: "sample_leap", label: "Leap Day: Feb 29, 2000", dob: "2000-02-29", time: "00:00" },
  { id: "sample_apollo", label: "Apollo 11: Jul 20, 1969", dob: "1969-07-20", time: "20:17" },
  { id: "sample_web", label: "World Wide Web: Aug 6, 1991", dob: "1991-08-06", time: "12:00" },
];

export default function AgeCalculatorView() {
  const isToolActive = useToolActive();
  const [today, setToday] = useState<string>(() => todayIsoDate());

  const [mode, setMode] = useState<AgeMode>("chronological");
  const [birthDate, setBirthDate] = useState<string>("1995-05-20");
  const [targetDate, setTargetDate] = useState<string>(() => todayIsoDate());
  const [includeTime, setIncludeTime] = useState<boolean>(false);
  const [birthTime, setBirthTime] = useState<string>("09:30");
  const [liveTicker, setLiveTicker] = useState<boolean>(false);
  const [nowTime, setNowTime] = useState<string>(() => currentTimeString());
  const [feb29Policy, setFeb29Policy] = useState<"mar1" | "feb28">("mar1");
  const [milestoneFilter, setMilestoneFilter] = useState<MilestoneFilter>("all");

  // Compare two dates state
  const [personADob, setPersonADob] = useState<string>("1992-03-14");
  const [personBDob, setPersonBDob] = useState<string>("1997-10-08");
  const [compareAsOf, setCompareAsOf] = useState<string>(() => todayIsoDate());

  // Target age finder state
  const [targetAmount, setTargetAmount] = useState<string>("10000");
  const [targetUnit, setTargetUnit] = useState<
    "years" | "months" | "weeks" | "days" | "hours" | "seconds"
  >("days");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState<boolean>(false);

  const isTargetToday = targetDate === today;

  useEffect(() => {
    if (!isToolActive || !liveTicker || !isTargetToday) return;
    const id = window.setInterval(() => {
      const currentDay = todayIsoDate();
      setNowTime(currentTimeString());
      setToday((prev) => {
        if (prev !== currentDay) {
          setTargetDate(currentDay);
          return currentDay;
        }
        return prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isToolActive, liveTicker, isTargetToday]);

  const birthValid = useMemo(() => parseIsoDateParts(birthDate) !== null, [birthDate]);
  const targetValid = useMemo(() => parseIsoDateParts(targetDate) !== null, [targetDate]);

  const effectiveTargetTime = liveTicker && isTargetToday ? nowTime : includeTime ? "23:59:59" : "00:00:00";
  const effectiveBirthTime = includeTime ? `${birthTime}:00` : "00:00:00";

  const chronological = useMemo(() => {
    return calculateCalendarAge(
      birthDate,
      targetDate,
      effectiveBirthTime,
      effectiveTargetTime,
    );
  }, [birthDate, targetDate, effectiveBirthTime, effectiveTargetTime]);

  const nextBirthday = useMemo(() => {
    return calculateNextBirthday(birthDate, targetDate, feb29Policy);
  }, [birthDate, targetDate, feb29Policy]);

  const birthFacts = useMemo(() => getBirthFacts(birthDate), [birthDate]);

  const milestones = useMemo(
    () => calculateMilestones(birthDate, targetDate),
    [birthDate, targetDate],
  );

  const filteredMilestones = useMemo(() => {
    if (milestoneFilter === "all") return milestones;
    if (milestoneFilter === "time") {
      return milestones.filter(
        (m) => m.category === "hours" || m.category === "seconds",
      );
    }
    return milestones.filter((m) => m.category === milestoneFilter);
  }, [milestones, milestoneFilter]);

  const comparison = useMemo(
    () => compareTwoPeople(personADob, personBDob, compareAsOf),
    [personADob, personBDob, compareAsOf],
  );

  const targetAgeResult = useMemo(() => {
    const parsed = Number(targetAmount);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return findTargetAgeDate(birthDate, parsed, targetUnit, today);
  }, [birthDate, targetAmount, targetUnit, today]);

  const isBornFeb29 = useMemo(() => {
    const p = parseIsoDateParts(birthDate);
    return p?.month === 2 && p?.day === 29;
  }, [birthDate]);

  const isInvertedRange = birthValid && targetValid && chronological === null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setCopyFailed(false);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  const resetToToday = () => {
    const current = todayIsoDate();
    setToday(current);
    setTargetDate(current);
    setCompareAsOf(current);
  };

  const summaryText = chronological
    ? [
        `Date of birth: ${formatReadableDate(birthDate)}`,
        `As of: ${formatReadableDate(targetDate)}`,
        `Age: ${chronological.years} years, ${chronological.months} months, ${chronological.days} days`,
        `Total days: ${chronological.totalDays.toLocaleString()}`,
        `Total weeks: ${chronological.totalWeeks.toLocaleString()} weeks, ${chronological.remainingDaysAfterWeeks} days`,
        nextBirthday
          ? nextBirthday.isBirthdayToday
            ? `Birthday today! Turning ${nextBirthday.turningAge}.`
            : `Next birthday: ${formatReadableDate(nextBirthday.nextDate)} (${nextBirthday.totalDaysRemaining} days remaining, turning ${nextBirthday.turningAge})`
          : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  return (
    <div className="age-workspace">
      <div className="age-content">
        <ToolHeader
          title="Age Calculator"
          description="Calculate exact chronological age in years, months, and days, track upcoming milestones, and compare ages between two dates."
          actions={
            <>
              <select
                aria-label="Load example birth date"
                defaultValue=""
                onChange={(e) => {
                  const found = SAMPLE_DATES.find((s) => s.id === e.target.value);
                  if (found) {
                    setBirthDate(found.dob);
                    setBirthTime(found.time);
                    setMode("chronological");
                  }
                }}
              >
                <option value="" disabled>
                  Load example…
                </option>
                {SAMPLE_DATES.map((sample) => (
                  <option key={sample.id} value={sample.id}>
                    {sample.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="workspace-secondary"
                onClick={resetToToday}
              >
                <Calendar size={14} />
                Today
              </button>
              {chronological && (
                <button
                  type="button"
                  className="workspace-secondary"
                  onClick={() => copyText(summaryText, "summary")}
                >
                  {copiedKey === "summary" ? (
                    <Check size={14} />
                  ) : (
                    <Copy size={14} />
                  )}
                  {copiedKey === "summary" ? "Copied" : "Copy summary"}
                </button>
              )}
            </>
          }
        />

        {copyFailed && (
          <p className="workspace-feedback" role="status">
            Clipboard access is blocked by browser permissions. Select the figures
            directly to copy them.
          </p>
        )}

        <nav className="age-tabs" aria-label="Age calculation mode">
          <button
            type="button"
            aria-current={mode === "chronological" ? "page" : undefined}
            onClick={() => setMode("chronological")}
          >
            <CalendarClock size={15} />
            Chronological Age
          </button>
          <button
            type="button"
            aria-current={mode === "compare" ? "page" : undefined}
            onClick={() => setMode("compare")}
          >
            <Users size={15} />
            Age Difference
          </button>
          <button
            type="button"
            aria-current={mode === "target" ? "page" : undefined}
            onClick={() => setMode("target")}
          >
            <Target size={15} />
            Target Age Finder
          </button>
        </nav>

        {/* TAB 1: CHRONOLOGICAL AGE & MILESTONES */}
        {mode === "chronological" && (
          <>
            <section className="age-surface" aria-label="Date inputs">
              <div className="age-input-grid">
                <div className="age-field">
                  <label htmlFor="age-dob">Date of birth (or start date)</label>
                  <div className="age-field-row">
                    <input
                      id="age-dob"
                      type="date"
                      className="age-input"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                    />
                    {includeTime && (
                      <input
                        id="age-dob-time"
                        aria-label="Birth time"
                        type="time"
                        className="age-input"
                        style={{ maxWidth: "130px" }}
                        value={birthTime}
                        onChange={(e) => setBirthTime(e.target.value)}
                      />
                    )}
                  </div>
                </div>

                <div className="age-field">
                  <label htmlFor="age-target">Calculate age as of</label>
                  <div className="age-field-row">
                    <input
                      id="age-target"
                      type="date"
                      className="age-input"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                    />
                    {!isTargetToday && (
                      <button
                        type="button"
                        className="age-btn-inline"
                        onClick={resetToToday}
                      >
                        Set today
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="age-options-bar">
                <div className="flex flex-wrap items-center gap-5">
                  <label className="age-checkbox">
                    <input
                      type="checkbox"
                      checked={includeTime}
                      onChange={(e) => setIncludeTime(e.target.checked)}
                    />
                    <span>Include birth time</span>
                  </label>

                  <button
                    type="button"
                    className="age-btn-inline"
                    aria-pressed={liveTicker && isTargetToday}
                    disabled={!isTargetToday}
                    onClick={() => setLiveTicker((v) => !v)}
                    title={
                      isTargetToday
                        ? "Toggle live second-by-second counter"
                        : "Set the target date to Today to enable live seconds"
                    }
                  >
                    <Clock size={13} />
                    {liveTicker && isTargetToday
                      ? "Live seconds: On"
                      : "Live seconds: Off"}
                  </button>
                </div>

                {isBornFeb29 && (
                  <div className="flex items-center gap-2">
                    <span>Non-leap birthday:</span>
                    <div className="age-filter-bar" role="group" aria-label="Leap day birthday preference">
                      <button
                        type="button"
                        aria-pressed={feb29Policy === "mar1"}
                        onClick={() => setFeb29Policy("mar1")}
                      >
                        Mar 1
                      </button>
                      <button
                        type="button"
                        aria-pressed={feb29Policy === "feb28"}
                        onClick={() => setFeb29Policy("feb28")}
                      >
                        Feb 28
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {isInvertedRange && (
              <div className="age-error-banner" role="status">
                <span>
                  Date of birth ({birthDate}) is after the target date ({targetDate}).
                  Chronological age requires the start date to be on or before the target date.
                </span>
                <button
                  type="button"
                  className="age-btn-inline"
                  onClick={() => {
                    setBirthDate(targetDate);
                    setTargetDate(birthDate);
                  }}
                >
                  <ArrowLeftRight size={14} />
                  Swap dates
                </button>
              </div>
            )}

            {(!birthValid || !targetValid) && (
              <div className="age-error-banner" role="status">
                <span>Enter valid calendar dates in YYYY-MM-DD format.</span>
              </div>
            )}

            {chronological && nextBirthday && (
              <>
                <section
                  className="age-surface age-hero"
                  aria-live="polite"
                  aria-label="Calculated age summary"
                >
                  <div>
                    <div className="age-kicker">Chronological age</div>
                    <div className="age-primary-readout" data-testid="age-primary-result">
                      <div className="age-unit-pair">
                        <strong>{chronological.years}</strong>
                        <span>{chronological.years === 1 ? "year" : "years"}</span>
                      </div>
                      <div className="age-unit-pair">
                        <strong>{chronological.months}</strong>
                        <span>{chronological.months === 1 ? "month" : "months"}</span>
                      </div>
                      <div className="age-unit-pair">
                        <strong>{chronological.days}</strong>
                        <span>{chronological.days === 1 ? "day" : "days"}</span>
                      </div>
                    </div>
                    <p className="age-subline">
                      {formatReadableDate(birthDate)} to {formatReadableDate(targetDate)}
                      {birthFacts ? ` · Born on a ${birthFacts.dayOfWeekBorn}` : ""}
                      {chronological.leapDaysLived > 0
                        ? ` · ${chronological.leapDaysLived} leap ${chronological.leapDaysLived === 1 ? "day" : "days"} passed`
                        : ""}
                    </p>
                  </div>

                  <div className="age-countdown-panel">
                    <div className="age-kicker">
                      {nextBirthday.isBirthdayToday
                        ? `Birthday today — turning ${nextBirthday.turningAge}`
                        : `Next birthday — turning ${nextBirthday.turningAge}`}
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-[#e8eee9]">
                      {nextBirthday.isBirthdayToday
                        ? `${formatReadableDate(nextBirthday.nextDate)}`
                        : `${nextBirthday.monthsRemaining} ${nextBirthday.monthsRemaining === 1 ? "month" : "months"}, ${nextBirthday.daysRemainingAfterMonths} ${nextBirthday.daysRemainingAfterMonths === 1 ? "day" : "days"} remaining (${nextBirthday.totalDaysRemaining.toLocaleString()} days)`}
                    </div>
                    <div className="text-xs text-[#b1bea8]">
                      {formatReadableDate(nextBirthday.nextDate)} · {nextBirthday.dayOfWeek}
                    </div>
                    <div
                      className="age-progress-track"
                      role="progressbar"
                      aria-valuenow={Math.round(nextBirthday.progressPercent)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Progress toward next birthday"
                    >
                      <div
                        className="age-progress-fill"
                        style={{ width: `${nextBirthday.progressPercent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-[#8fa397] tabular-nums">
                      <span>{nextBirthday.progressPercent.toFixed(1)}% through current year</span>
                      <span>
                        {nextBirthday.isBirthdayToday
                          ? "100%"
                          : `${nextBirthday.totalDaysRemaining}d left`}
                      </span>
                    </div>
                    {nextBirthday.leapNote && (
                      <p className="text-[11px] text-[#b1bea8]">{nextBirthday.leapNote}</p>
                    )}
                  </div>
                </section>

                {/* Total elapsed units grid */}
                <section className="age-metrics-grid" aria-label="Age in single units">
                  <div className="age-metric-cell">
                    <span>Total months</span>
                    <strong>{chronological.totalMonths.toLocaleString()}</strong>
                    <small>
                      Plus {chronological.days} {chronological.days === 1 ? "day" : "days"}
                    </small>
                  </div>
                  <div className="age-metric-cell">
                    <span>Total weeks</span>
                    <strong>{chronological.totalWeeks.toLocaleString()}</strong>
                    <small>
                      Plus {chronological.remainingDaysAfterWeeks}{" "}
                      {chronological.remainingDaysAfterWeeks === 1 ? "day" : "days"}
                    </small>
                  </div>
                  <div className="age-metric-cell">
                    <span>Total calendar days</span>
                    <strong>{chronological.totalDays.toLocaleString()}</strong>
                    <small>Exact UTC day difference</small>
                  </div>
                  <div className="age-metric-cell">
                    <span>Total hours</span>
                    <strong>{chronological.totalHours.toLocaleString()}</strong>
                    <small>
                      {includeTime
                        ? `From ${birthTime}`
                        : liveTicker && isTargetToday
                          ? "Live local clock"
                          : "Calendar day boundary"}
                    </small>
                  </div>
                  <div className="age-metric-cell">
                    <span>Total minutes</span>
                    <strong>{chronological.totalMinutes.toLocaleString()}</strong>
                    <small>Elapsed minutes</small>
                  </div>
                  <div className="age-metric-cell">
                    <span>Total seconds</span>
                    <strong>{chronological.totalSeconds.toLocaleString()}</strong>
                    <small>
                      {liveTicker && isTargetToday ? "Updating every second" : "Elapsed seconds"}
                    </small>
                  </div>
                </section>

                {/* Life Milestones Table */}
                <section className="age-surface" aria-label="Life milestones">
                  <div className="age-section-head">
                    <h2>Milestone Dates</h2>
                    <div className="age-filter-bar" role="group" aria-label="Filter milestones">
                      {(
                        [
                          ["all", "All"],
                          ["days", "Days"],
                          ["time", "Hours & Seconds"],
                          ["birthday", "Birthdays"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={milestoneFilter === id}
                          onClick={() => setMilestoneFilter(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="age-table-wrap">
                    <table className="age-table">
                      <thead>
                        <tr>
                          <th>Milestone</th>
                          <th>Calendar date</th>
                          <th>Status relative to {targetDate}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredMilestones.map((m) => (
                          <tr key={m.id}>
                            <td>{m.label}</td>
                            <td className="mono">{formatReadableDate(m.date)}</td>
                            <td>
                              {m.daysDelta === 0 ? (
                                <span className="age-status-reached">Exact date</span>
                              ) : m.reached ? (
                                <span className="age-status-reached">
                                  Reached ({Math.abs(m.daysDelta).toLocaleString()} days prior)
                                </span>
                              ) : (
                                <span className="age-status-upcoming">
                                  In {m.daysDelta.toLocaleString()} days
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Birth context & calendar details */}
                {birthFacts && (
                  <AdvancedSection
                    title="Birth context & calendar details"
                    description={`${birthFacts.dayOfWeekBorn} · ${birthFacts.westernZodiac} · ${birthFacts.generationLabel}`}
                  >
                    <div className="age-facts-grid">
                      <div className="age-fact-item">
                        <span>Day of week born</span>
                        <strong>{birthFacts.dayOfWeekBorn}</strong>
                      </div>
                      <div className="age-fact-item">
                        <span>Day of year</span>
                        <strong className="font-mono tabular-nums">
                          Day {birthFacts.dayOfYearBorn} of {birthFacts.isLeapYearBorn ? 366 : 365} (Q{birthFacts.quarterBorn})
                        </strong>
                      </div>
                      <div className="age-fact-item">
                        <span>Leap year at birth</span>
                        <strong>
                          {birthFacts.isLeapYearBorn ? "Yes (366 days)" : "No (365 days)"}
                        </strong>
                      </div>
                      <div className="age-fact-item">
                        <span>Western zodiac sign</span>
                        <strong>{birthFacts.westernZodiac}</strong>
                      </div>
                      <div className="age-fact-item">
                        <span>Chinese zodiac year</span>
                        <strong>Year of the {birthFacts.chineseZodiac}</strong>
                      </div>
                      <div className="age-fact-item">
                        <span>Generation cohort</span>
                        <strong>{birthFacts.generationLabel}</strong>
                      </div>
                    </div>
                    {chronological.leapYearsList.length > 0 && (
                      <p className="mt-4 text-xs text-[#b1bea8] leading-relaxed">
                        Feb 29 dates passed ({chronological.leapYearsList.length}):{" "}
                        <span className="font-mono text-[#e8eee9]">
                          {chronological.leapYearsList.join(", ")}
                        </span>
                      </p>
                    )}
                  </AdvancedSection>
                )}
              </>
            )}
          </>
        )}

        {/* TAB 2: COMPARE TWO PEOPLE / DATES */}
        {mode === "compare" && (
          <>
            <section className="age-surface" aria-label="Compare two dates of birth">
              <div className="age-input-grid">
                <div className="age-field">
                  <label htmlFor="compare-dob-a">Person A / First date</label>
                  <input
                    id="compare-dob-a"
                    type="date"
                    className="age-input"
                    value={personADob}
                    onChange={(e) => setPersonADob(e.target.value)}
                  />
                </div>
                <div className="age-field">
                  <label htmlFor="compare-dob-b">Person B / Second date</label>
                  <div className="age-field-row">
                    <input
                      id="compare-dob-b"
                      type="date"
                      className="age-input"
                      value={personBDob}
                      onChange={(e) => setPersonBDob(e.target.value)}
                    />
                    <button
                      type="button"
                      className="age-btn-inline"
                      onClick={() => {
                        setPersonADob(personBDob);
                        setPersonBDob(personADob);
                      }}
                    >
                      <ArrowLeftRight size={14} />
                      Swap
                    </button>
                  </div>
                </div>
              </div>

              <div className="age-options-bar">
                <div className="age-field" style={{ maxWidth: "280px" }}>
                  <label htmlFor="compare-as-of">Compare ratio as of</label>
                  <input
                    id="compare-as-of"
                    type="date"
                    className="age-input"
                    value={compareAsOf}
                    onChange={(e) => setCompareAsOf(e.target.value)}
                  />
                </div>
              </div>
            </section>

            {comparison ? (
              <>
                <section className="age-surface" aria-live="polite">
                  <div className="age-kicker">
                    {comparison.olderPerson === "same"
                      ? "Both dates are identical"
                      : `Person ${comparison.olderPerson} is older by`}
                  </div>
                  <div className="age-primary-readout">
                    <div className="age-unit-pair">
                      <strong>{comparison.gap.years}</strong>
                      <span>{comparison.gap.years === 1 ? "year" : "years"}</span>
                    </div>
                    <div className="age-unit-pair">
                      <strong>{comparison.gap.months}</strong>
                      <span>{comparison.gap.months === 1 ? "month" : "months"}</span>
                    </div>
                    <div className="age-unit-pair">
                      <strong>{comparison.gap.days}</strong>
                      <span>{comparison.gap.days === 1 ? "day" : "days"}</span>
                    </div>
                  </div>
                  <p className="age-subline">
                    Exact separation: {comparison.gap.totalDays.toLocaleString()} days ·{" "}
                    {comparison.gap.totalWeeks.toLocaleString()} weeks,{" "}
                    {comparison.gap.remainingDaysAfterWeeks} days
                  </p>
                </section>

                <section className="age-metrics-grid">
                  <div className="age-metric-cell">
                    <span>Total days apart</span>
                    <strong>{comparison.gap.totalDays.toLocaleString()}</strong>
                    <small>Calendar day difference</small>
                  </div>
                  <div className="age-metric-cell">
                    <span>Age ratio on {compareAsOf}</span>
                    <strong>
                      {comparison.ageRatioAtTarget !== null
                        ? `${comparison.ageRatioAtTarget.toFixed(2)}×`
                        : "N/A"}
                    </strong>
                    <small>
                      {comparison.ageRatioAtTarget !== null
                        ? "Older divided by younger"
                        : "Younger date has not started yet"}
                    </small>
                  </div>
                  <div className="age-metric-cell">
                    <span>Twice as old (exact days)</span>
                    <strong>
                      {comparison.twiceAsOldDate
                        ? formatReadableDate(comparison.twiceAsOldDate)
                        : "Same date"}
                    </strong>
                    <small>
                      {comparison.twiceAsOldAgeYounger !== null
                        ? `Younger is ~${comparison.twiceAsOldAgeYounger.toFixed(1)} yrs old`
                        : "Identical ages"}
                    </small>
                  </div>
                </section>
              </>
            ) : (
              <div className="age-error-banner" role="status">
                <span>Enter valid calendar dates for both entries and the comparison date.</span>
              </div>
            )}
          </>
        )}

        {/* TAB 3: TARGET AGE FINDER */}
        {mode === "target" && (
          <>
            <section className="age-surface" aria-label="Target age finder">
              <div className="age-input-grid">
                <div className="age-field">
                  <label htmlFor="target-dob">Date of birth</label>
                  <input
                    id="target-dob"
                    type="date"
                    className="age-input"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                  />
                </div>

                <div className="age-field">
                  <label htmlFor="target-amount">Find date when age reaches</label>
                  <div className="age-field-row">
                    <input
                      id="target-amount"
                      type="number"
                      min="0"
                      step="any"
                      className="age-input"
                      value={targetAmount}
                      onChange={(e) => setTargetAmount(e.target.value)}
                    />
                    <select
                      aria-label="Target age unit"
                      className="age-input"
                      style={{ maxWidth: "145px" }}
                      value={targetUnit}
                      onChange={(e) =>
                        setTargetUnit(
                          e.target.value as
                            | "years"
                            | "months"
                            | "weeks"
                            | "days"
                            | "hours"
                            | "seconds",
                        )
                      }
                    >
                      <option value="years">Years</option>
                      <option value="months">Months</option>
                      <option value="weeks">Weeks</option>
                      <option value="days">Days</option>
                      <option value="hours">Hours</option>
                      <option value="seconds">Seconds</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="age-options-bar">
                <div className="flex flex-wrap items-center gap-2">
                  <span>Quick targets:</span>
                  {[
                    { label: "10,000 days", amount: "10000", unit: "days" as const },
                    { label: "1B seconds", amount: "1000000000", unit: "seconds" as const },
                    { label: "500k hours", amount: "500000", unit: "hours" as const },
                    { label: "65 years", amount: "65", unit: "years" as const },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="age-btn-inline"
                      onClick={() => {
                        setTargetAmount(preset.amount);
                        setTargetUnit(preset.unit);
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {targetAgeResult ? (
              <section className="age-surface" aria-live="polite">
                <div className="age-kicker">
                  {Number(targetAmount).toLocaleString()} {targetUnit} from{" "}
                  {formatReadableDate(birthDate)}
                </div>
                <div className="age-primary-readout">
                  <div className="age-unit-pair">
                    <strong>{formatReadableDate(targetAgeResult.date)}</strong>
                  </div>
                </div>
                <p className="age-subline">
                  Falls on a {targetAgeResult.dayOfWeek} ·{" "}
                  {targetAgeResult.daysFromToday === 0
                    ? "That is today"
                    : targetAgeResult.daysFromToday > 0
                      ? `${targetAgeResult.daysFromToday.toLocaleString()} days from today`
                      : `${Math.abs(targetAgeResult.daysFromToday).toLocaleString()} days ago`}
                </p>
              </section>
            ) : (
              <div className="age-error-banner" role="status">
                <span>Enter a valid date of birth and a non-negative target amount.</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

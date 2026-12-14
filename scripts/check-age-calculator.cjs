const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename
  );

const {
  calculateCalendarAge,
  calculateNextBirthday,
  compareTwoPeople,
  findTargetAgeDate,
  getBirthFacts,
  isLeapYear,
} = require('../src/components/AgeCalculator/ageUtils.ts');

// 1. Standard worked example
const worked = calculateCalendarAge('1995-05-20', '2026-12-13');
assert.ok(worked);
assert.equal(worked.years, 31);
assert.equal(worked.months, 6);
assert.equal(worked.days, 23);
assert.equal(worked.totalDays, 11530);
assert.equal(worked.totalWeeks, 1647);
assert.equal(worked.remainingDaysAfterWeeks, 1);
assert.equal(worked.leapDaysLived, 8);

// 2. Month-end clamping (Jan 31 -> Mar 1 in non-leap and leap years)
const jan31NonLeap = calculateCalendarAge('2001-01-31', '2001-03-01');
assert.deepEqual(
  { y: jan31NonLeap.years, m: jan31NonLeap.months, d: jan31NonLeap.days },
  { y: 0, m: 1, d: 1 }
);

const jan31Leap = calculateCalendarAge('2000-01-31', '2000-03-01');
assert.deepEqual(
  { y: jan31Leap.years, m: jan31Leap.months, d: jan31Leap.days },
  { y: 0, m: 1, d: 1 }
);

// 3. Inverted date range returns null cleanly
assert.equal(calculateCalendarAge('2026-12-14', '2026-12-13'), null);

// 4. Leap day birthday handling (Feb 29, 2000)
assert.equal(isLeapYear(2000), true);
assert.equal(isLeapYear(1900), false);
assert.equal(isLeapYear(2024), true);

const nextBdayMar1 = calculateNextBirthday('2000-02-29', '2026-12-13', 'mar1');
assert.equal(nextBdayMar1.nextDate, '2027-03-01');
assert.equal(nextBdayMar1.turningAge, 27);

const nextBdayFeb28 = calculateNextBirthday('2000-02-29', '2026-12-13', 'feb28');
assert.equal(nextBdayFeb28.nextDate, '2027-02-28');
assert.equal(nextBdayFeb28.turningAge, 27);

const exactBirthday = calculateNextBirthday('1995-05-20', '2026-05-20');
assert.equal(exactBirthday.isBirthdayToday, true);
assert.equal(exactBirthday.totalDaysRemaining, 0);
assert.equal(exactBirthday.turningAge, 31);

// 5. Compare two dates & twice-as-old calculation (exact days: 1990->2000 has 2 leap days = 3652d; 2000->2010 has 3 leap days = 3653d)
const cmp = compareTwoPeople('1990-01-01', '2000-01-01', '2020-01-01');
assert.equal(cmp.olderPerson, 'A');
assert.equal(cmp.gap.years, 10);
assert.equal(cmp.twiceAsOldDate, '2009-12-31');

// 6. Target age finder
const target10k = findTargetAgeDate('2000-01-01', 10000, 'days', '2026-12-13');
assert.equal(target10k.date, '2027-05-19');

// 7. Birth facts
const facts = getBirthFacts('1995-05-20');
assert.equal(facts.dayOfWeekBorn, 'Saturday');
assert.equal(facts.westernZodiac, 'Taurus');
assert.equal(facts.chineseZodiac, 'Pig');

console.log('PASS: all age calculation, leap-year, month-end, comparison and milestone unit tests.');

import assert from 'assert';
import {
  SCHEDULE_TYPE_PRESETS,
  applyScheduleTypePreset,
  buildLiveScheduleSummary,
  formatJobWorkSchedule,
  paidHoursPerDay,
  scheduledHoursPerWeek,
  twoWeekFundingHours,
} from '../src/utils/workSchedule.js';

function testFourTenPreset() {
  const preset = applyScheduleTypePreset('four_ten');
  assert.deepEqual(preset.standardWorkDays, [1, 2, 3, 4]);
  assert.equal(preset.hoursPerDay, '10');
  assert.equal(preset.dailyStartTime, '07:00');
  assert.equal(preset.dailyEndTime, '17:30');
  assert.equal(preset.unpaidBreakMinutes, '30');

  const paid = paidHoursPerDay({
    startTime: preset.dailyStartTime,
    endTime: preset.dailyEndTime,
    unpaidBreakMinutes: preset.unpaidBreakMinutes,
  });
  assert.equal(paid, 10);
  assert.equal(scheduledHoursPerWeek(10, preset.standardWorkDays), 40);
  assert.equal(twoWeekFundingHours(10, preset.standardWorkDays), 80);
}

function testFiveEightPreset() {
  const preset = applyScheduleTypePreset('five_eight');
  assert.deepEqual(preset.standardWorkDays, [1, 2, 3, 4, 5]);
  assert.equal(scheduledHoursPerWeek(8, preset.standardWorkDays), 40);
  assert.equal(twoWeekFundingHours(8, preset.standardWorkDays), 80);
}

function testCustomPaidHours() {
  const paid = paidHoursPerDay({
    startTime: '08:00',
    endTime: '16:00',
    unpaidBreakMinutes: 0,
  });
  assert.equal(paid, 8);
  assert.equal(scheduledHoursPerWeek(8, [2, 3, 4]), 24);
}

function testLiveSummary() {
  const live = buildLiveScheduleSummary({
    scheduleType: 'four_ten',
    standardWorkDays: [1, 2, 3, 4],
    dailyStartTime: '07:00',
    dailyEndTime: '17:30',
    unpaidBreakMinutes: 30,
    hoursPerDay: 10,
  });
  assert.equal(live.badge, '4/10');
  assert.match(live.summary, /Monday–Thursday/);
  assert.match(live.summary, /7:00 AM–5:30 PM/);
  assert.match(live.summary, /30-minute unpaid lunch/);
  assert.match(live.summary, /40 hours\/week/);
  assert.equal(live.twoWeekHours, 80);
}

function testLegacyFallbackDoesNotInventBadge() {
  const formatted = formatJobWorkSchedule({
    hours_per_day: 8,
    standard_work_days: [1, 2, 3, 4, 5],
  });
  assert.equal(formatted.confirmed, false);
  assert.equal(formatted.badge, null);
  assert.equal(formatted.weeklyPaidHours, 40);
}

function testConfirmedDisplay() {
  const formatted = formatJobWorkSchedule({
    schedule_type: 'four_ten',
    work_schedule_display: {
      confirmed: true,
      badge: '4/10',
      short_label: 'Four 10-hour shifts',
      work_days_label: 'Monday–Thursday',
      hours_label: '7:00 AM–5:30 PM',
      scheduled_hours_per_week: 40,
      compact_summary: 'Monday–Thursday | 7:00 AM–5:30 PM | 30-minute unpaid lunch | 40 hours/week',
    },
  });
  assert.equal(formatted.confirmed, true);
  assert.equal(formatted.badge, '4/10');
  assert.equal(formatted.title, '4/10 (Four 10-hour shifts)');
}

function testAllPresetsDefined() {
  [
    'five_eight',
    'four_ten',
    'three_twelve',
    'four_twelve',
    'five_ten',
    'six_ten',
    'custom',
  ].forEach((key) => {
    assert.ok(SCHEDULE_TYPE_PRESETS[key], `missing preset ${key}`);
  });
}

testFourTenPreset();
testFiveEightPreset();
testCustomPaidHours();
testLiveSummary();
testLegacyFallbackDoesNotInventBadge();
testConfirmedDisplay();
testAllPresetsDefined();

console.log('workSchedule.test.mjs passed');

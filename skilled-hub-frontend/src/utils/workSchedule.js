export const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 7, label: 'Sunday' },
];

export const WEEKEND_WORK_OPTIONS = [
  { value: 'prohibited', label: 'No weekend work' },
  { value: 'optional', label: 'Weekend work may be offered if needed' },
  { value: 'required', label: 'Weekend work is required as part of this job' },
];

export const DAY_WORK_POLICY_OPTIONS = [
  { value: 'unavailable', label: 'Not available' },
  { value: 'normal_rate', label: 'Available at normal rate' },
  { value: 'premium_rate', label: 'Available with premium pay' },
];

export const DEFAULT_STANDARD_WORK_DAYS = [1, 2, 3, 4, 5];

export const SCHEDULE_TYPE_PRESETS = {
  five_eight: {
    value: 'five_eight',
    badge: '5/8',
    label: '5/8 — 5 days/week, 8 hours/day (40 hours)',
    shortLabel: 'Five 8-hour shifts',
    workDays: [1, 2, 3, 4, 5],
    paidHoursPerDay: 8,
    dailyStartTime: '08:00',
    dailyEndTime: '17:00',
    unpaidBreakMinutes: 60,
  },
  four_ten: {
    value: 'four_ten',
    badge: '4/10',
    label: '4/10 — 4 days/week, 10 hours/day (40 hours)',
    shortLabel: 'Four 10-hour shifts',
    workDays: [1, 2, 3, 4],
    paidHoursPerDay: 10,
    dailyStartTime: '07:00',
    dailyEndTime: '17:30',
    unpaidBreakMinutes: 30,
  },
  three_twelve: {
    value: 'three_twelve',
    badge: '3/12',
    label: '3/12 — 3 days/week, 12 hours/day (36 hours)',
    shortLabel: 'Three 12-hour shifts',
    workDays: [1, 2, 3],
    paidHoursPerDay: 12,
    dailyStartTime: '06:00',
    dailyEndTime: '18:30',
    unpaidBreakMinutes: 30,
  },
  four_twelve: {
    value: 'four_twelve',
    badge: '4/12',
    label: '4/12 — 4 days/week, 12 hours/day (48 hours)',
    shortLabel: 'Four 12-hour shifts',
    workDays: [1, 2, 3, 4],
    paidHoursPerDay: 12,
    dailyStartTime: '06:00',
    dailyEndTime: '18:30',
    unpaidBreakMinutes: 30,
  },
  five_ten: {
    value: 'five_ten',
    badge: '5/10',
    label: '5/10 — 5 days/week, 10 hours/day (50 hours)',
    shortLabel: 'Five 10-hour shifts',
    workDays: [1, 2, 3, 4, 5],
    paidHoursPerDay: 10,
    dailyStartTime: '07:00',
    dailyEndTime: '17:30',
    unpaidBreakMinutes: 30,
  },
  six_ten: {
    value: 'six_ten',
    badge: '6/10',
    label: '6/10 — 6 days/week, 10 hours/day (60 hours)',
    shortLabel: 'Six 10-hour shifts',
    workDays: [1, 2, 3, 4, 5, 6],
    paidHoursPerDay: 10,
    dailyStartTime: '07:00',
    dailyEndTime: '17:30',
    unpaidBreakMinutes: 30,
  },
  custom: {
    value: 'custom',
    badge: 'Custom',
    label: 'Custom Schedule',
    shortLabel: 'Custom schedule',
    workDays: [1, 2, 3, 4, 5],
    paidHoursPerDay: 8,
    dailyStartTime: '08:00',
    dailyEndTime: '17:00',
    unpaidBreakMinutes: 60,
  },
};

export const SCHEDULE_TYPE_OPTIONS = Object.values(SCHEDULE_TYPE_PRESETS);

export const toMultiplierLabel = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  if (num === 1) return 'Normal rate';
  if (num === 1.5) return 'Time and a half';
  if (num === 2) return 'Double time';
  return `${num.toFixed(1)}× regular rate`;
};

export const formatWeekdayList = (days) => {
  const set = new Set(Array.isArray(days) ? days.map((d) => Number(d)) : []);
  return WEEKDAY_OPTIONS.filter((d) => set.has(d.value)).map((d) => d.label).join(', ');
};

export const formatWeekdayRange = (days) => {
  const selected = (Array.isArray(days) ? days : [])
    .map((d) => Number(d))
    .filter((d) => d >= 1 && d <= 7)
    .sort((a, b) => a - b);
  if (!selected.length) return null;
  const labels = selected.map((d) => WEEKDAY_OPTIONS.find((o) => o.value === d)?.label).filter(Boolean);
  if (labels.length === 1) return labels[0];
  const consecutive = selected.every((day, idx) => idx === 0 || day === selected[idx - 1] + 1);
  if (consecutive) return `${labels[0]}–${labels[labels.length - 1]}`;
  return labels.join(', ');
};

export const isWeekendDay = (cwday) => cwday === 6 || cwday === 7;

const parseTimeToMinutes = (value) => {
  if (!value || typeof value !== 'string') return null;
  const match = value.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return (Number(match[1]) * 60) + Number(match[2]);
};

export const formatTimeLabel = (value) => {
  const minutes = parseTimeToMinutes(value);
  if (minutes == null) return null;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHour}:${String(mins).padStart(2, '0')} ${period}`;
};

export const wallClockHours = (startTime, endTime) => {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start == null || end == null) return null;
  let span = end - start;
  if (span <= 0) span += 24 * 60;
  return span / 60;
};

export const paidHoursPerDay = ({ startTime, endTime, unpaidBreakMinutes = 0 }) => {
  const wall = wallClockHours(startTime, endTime);
  if (wall == null) return null;
  const paid = wall - (Math.max(0, Number(unpaidBreakMinutes) || 0) / 60);
  if (!(paid > 0)) return null;
  return Math.round(paid * 100) / 100;
};

export const scheduledHoursPerWeek = (hoursPerDay, workDays) => {
  const hpd = Number(hoursPerDay);
  const days = (Array.isArray(workDays) ? workDays : [])
    .map((d) => Number(d))
    .filter((d) => d >= 1 && d <= 7);
  if (!Number.isFinite(hpd) || days.length === 0) return null;
  return Math.round(hpd * days.length * 100) / 100;
};

export const twoWeekFundingHours = (hoursPerDay, workDays) => {
  const weekly = scheduledHoursPerWeek(hoursPerDay, workDays);
  return weekly == null ? null : Math.round(weekly * 2 * 100) / 100;
};

export const breakLabel = (unpaidBreakMinutes) => {
  const minutes = Math.max(0, Number(unpaidBreakMinutes) || 0);
  if (!minutes) return null;
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours}-hour unpaid ${hours === 1 ? 'lunch' : 'break'}`;
  }
  if (minutes > 60) {
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return `${hours}h ${rem}m unpaid break`;
  }
  return `${minutes}-minute unpaid lunch`;
};

export const buildShiftsFromDailyTimes = (workDays, startTime, endTime) => {
  if (!startTime || !endTime) return {};
  const shift = { start_time: startTime, end_time: endTime };
  return (Array.isArray(workDays) ? workDays : []).reduce((acc, day) => {
    acc[String(day)] = { ...shift };
    return acc;
  }, {});
};

export const applyScheduleTypePreset = (scheduleType) => {
  const preset = SCHEDULE_TYPE_PRESETS[scheduleType] || SCHEDULE_TYPE_PRESETS.custom;
  const includesSaturday = preset.workDays.includes(6);
  const includesSunday = preset.workDays.includes(7);
  const includesWeekend = includesSaturday || includesSunday;
  return {
    scheduleType: preset.value,
    standardWorkDays: [...preset.workDays],
    hoursPerDay: String(preset.paidHoursPerDay),
    dailyStartTime: preset.dailyStartTime,
    dailyEndTime: preset.dailyEndTime,
    unpaidBreakMinutes: String(preset.unpaidBreakMinutes),
    standardDayShifts: buildShiftsFromDailyTimes(preset.workDays, preset.dailyStartTime, preset.dailyEndTime),
    weekendWorkPolicy: includesWeekend ? 'required' : 'prohibited',
    saturdayWorkPolicy: includesSaturday ? 'normal_rate' : 'unavailable',
    sundayWorkPolicy: includesSunday ? 'normal_rate' : 'unavailable',
  };
};

export const buildLiveScheduleSummary = ({
  scheduleType,
  standardWorkDays,
  dailyStartTime,
  dailyEndTime,
  unpaidBreakMinutes,
  hoursPerDay,
}) => {
  const preset = SCHEDULE_TYPE_PRESETS[scheduleType];
  const parts = [];
  const dayLabel = formatWeekdayRange(standardWorkDays);
  if (dayLabel) parts.push(dayLabel);

  const startLabel = formatTimeLabel(dailyStartTime);
  const endLabel = formatTimeLabel(dailyEndTime);
  if (startLabel && endLabel) parts.push(`${startLabel}–${endLabel}`);

  const breakText = breakLabel(unpaidBreakMinutes);
  if (breakText) parts.push(breakText);

  const weekly = scheduledHoursPerWeek(hoursPerDay, standardWorkDays);
  if (weekly != null) parts.push(`${weekly} hours/week`);

  const summary = parts.join(' | ');
  if (preset && preset.value !== 'custom') {
    return {
      badge: preset.badge,
      shortLabel: preset.shortLabel,
      summary: summary || `${preset.badge} (${preset.shortLabel})`,
      weeklyHours: weekly,
      twoWeekHours: twoWeekFundingHours(hoursPerDay, standardWorkDays),
    };
  }
  return {
    badge: preset?.badge || null,
    shortLabel: preset?.shortLabel || null,
    summary: summary || null,
    weeklyHours: weekly,
    twoWeekHours: twoWeekFundingHours(hoursPerDay, standardWorkDays),
  };
};

export const computeExpectedCompletion = ({
  startAt,
  workDaysCount,
  hoursPerDay,
  standardWorkDays,
  unpaidBreakMinutes,
}) => {
  if (!startAt) return '';
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return '';

  const selectedDays = (Array.isArray(standardWorkDays) && standardWorkDays.length > 0 ? standardWorkDays : DEFAULT_STANDARD_WORK_DAYS)
    .map((d) => Number(d));
  const neededDays = Math.max(1, Number.parseInt(workDaysCount, 10) || 1);
  const hpd = Math.max(1, Number.parseFloat(hoursPerDay) || 8);
  const breakHours = unpaidBreakMinutes == null || unpaidBreakMinutes === ''
    ? 1
    : Math.max(0, Number(unpaidBreakMinutes) || 0) / 60;

  let worked = 0;
  const end = new Date(start);
  while (worked < neededDays) {
    const jsDay = end.getDay();
    const cwday = jsDay === 0 ? 7 : jsDay;
    if (selectedDays.includes(cwday)) worked += 1;
    if (worked >= neededDays) break;
    end.setDate(end.getDate() + 1);
  }
  const totalMinutes = Math.round((hpd + breakHours) * 60);
  end.setHours(start.getHours(), start.getMinutes() + totalMinutes, 0, 0);
  return end.toISOString();
};

export const buildScheduleSummary = ({
  standardWorkDays,
  weekendWorkPolicy,
  saturdayWorkPolicy,
  sundayWorkPolicy,
  saturdayMultiplier,
  sundayMultiplier,
  overtimeEnabled,
  overtimeMultiplier,
}) => {
  const weekdayLine = `Work is expected ${formatWeekdayList(standardWorkDays) || 'Monday through Friday'}.`;
  let weekendLine = 'No work will take place Saturday or Sunday. If unfinished Friday, work resumes the next scheduled day.';

  if (weekendWorkPolicy === 'optional') {
    const sat = saturdayWorkPolicy === 'premium_rate'
      ? `Saturday may be offered at ${toMultiplierLabel(saturdayMultiplier || 1.5)}.`
      : saturdayWorkPolicy === 'normal_rate'
        ? 'Saturday may be offered at normal rate.'
        : 'Saturday is not permitted.';
    const sun = sundayWorkPolicy === 'premium_rate'
      ? `Sunday may be offered at ${toMultiplierLabel(sundayMultiplier || 1.5)}.`
      : sundayWorkPolicy === 'normal_rate'
        ? 'Sunday may be offered at normal rate.'
        : 'Sunday is not permitted.';
    weekendLine = `${sat} ${sun} Weekend work requires company approval and technician acceptance.`;
  }

  if (weekendWorkPolicy === 'required') {
    const sat = saturdayWorkPolicy === 'unavailable' ? '' : `Saturday is required (${toMultiplierLabel(saturdayWorkPolicy === 'premium_rate' ? (saturdayMultiplier || 1.5) : 1.0)}).`;
    const sun = sundayWorkPolicy === 'unavailable' ? '' : `Sunday is required (${toMultiplierLabel(sundayWorkPolicy === 'premium_rate' ? (sundayMultiplier || 1.5) : 1.0)}).`;
    weekendLine = `${sat} ${sun}`.trim();
  }

  const overtimeLine = overtimeEnabled
    ? `Overtime applies at ${Number(overtimeMultiplier || 1.5).toFixed(1)}× when thresholds are met.`
    : 'Overtime is not enabled for this job.';

  return `${weekdayLine} ${weekendLine} ${overtimeLine}`;
};

export const scheduleBadgeForJob = (job) => {
  if (!job) return null;
  if (job.work_schedule_display?.badge) return job.work_schedule_display.badge;
  if (job.schedule_type && SCHEDULE_TYPE_PRESETS[job.schedule_type]) {
    return SCHEDULE_TYPE_PRESETS[job.schedule_type].badge;
  }
  return null;
};

export const formatJobWorkSchedule = (job) => {
  if (!job) return null;
  const display = job.work_schedule_display;
  if (display?.confirmed) {
    return {
      badge: display.badge || null,
      title: display.badge && display.short_label
        ? `${display.badge} (${display.short_label})`
        : display.short_label || display.badge || 'Work schedule',
      days: display.work_days_label || formatWeekdayRange(job.standard_work_days),
      hours: display.hours_label || null,
      weeklyPaidHours: display.scheduled_hours_per_week ?? job.scheduled_hours_per_week ?? null,
      compact: display.compact_summary || null,
      confirmed: true,
    };
  }

  // Legacy / unset: show working days + hours/day without asserting a named schedule.
  const days = formatWeekdayRange(job.standard_work_days);
  const weekly = job.scheduled_hours_per_week
    ?? scheduledHoursPerWeek(job.hours_per_day, job.standard_work_days);
  if (!days && job.hours_per_day == null && weekly == null) return null;
  return {
    badge: null,
    title: 'Work schedule',
    days: days || null,
    hours: job.hours_per_day != null ? `${job.hours_per_day} hr/day` : null,
    weeklyPaidHours: weekly,
    compact: [days, job.hours_per_day != null ? `${job.hours_per_day} hr/day` : null, weekly != null ? `${weekly} hours/week` : null]
      .filter(Boolean)
      .join(' | ') || null,
    confirmed: false,
  };
};

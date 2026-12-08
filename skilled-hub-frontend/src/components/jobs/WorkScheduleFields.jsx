import React, { useMemo } from 'react';
import {
  SCHEDULE_TYPE_OPTIONS,
  WEEKDAY_OPTIONS,
  applyScheduleTypePreset,
  buildLiveScheduleSummary,
  buildShiftsFromDailyTimes,
  paidHoursPerDay,
} from '../../utils/workSchedule';

/**
 * Shared Work Schedule section for job create/edit.
 * Selecting a preset (e.g. 4/10) fills days, hours, and daily times; companies can still override.
 */
const WorkScheduleFields = ({
  scheduleType,
  standardWorkDays,
  dailyStartTime,
  dailyEndTime,
  unpaidBreakMinutes,
  hoursPerDay,
  disabled = false,
  labelClass,
  fieldClass,
  onChange,
  onOpenCalendar,
}) => {
  const live = useMemo(
    () => buildLiveScheduleSummary({
      scheduleType,
      standardWorkDays,
      dailyStartTime,
      dailyEndTime,
      unpaidBreakMinutes,
      hoursPerDay,
    }),
    [scheduleType, standardWorkDays, dailyStartTime, dailyEndTime, unpaidBreakMinutes, hoursPerDay]
  );

  const emit = (patch) => {
    if (typeof onChange === 'function') onChange(patch);
  };

  const handleScheduleTypeChange = (nextType) => {
    const preset = applyScheduleTypePreset(nextType);
    emit({
      scheduleType: preset.scheduleType,
      standardWorkDays: preset.standardWorkDays,
      hoursPerDay: preset.hoursPerDay,
      dailyStartTime: preset.dailyStartTime,
      dailyEndTime: preset.dailyEndTime,
      unpaidBreakMinutes: preset.unpaidBreakMinutes,
      standardDayShifts: preset.standardDayShifts,
      weekendWorkPolicy: preset.weekendWorkPolicy,
      saturdayWorkPolicy: preset.saturdayWorkPolicy,
      sundayWorkPolicy: preset.sundayWorkPolicy,
    });
  };

  const syncHoursFromTimes = ({
    start = dailyStartTime,
    end = dailyEndTime,
    breakMinutes = unpaidBreakMinutes,
    days = standardWorkDays,
  }) => {
    const paid = paidHoursPerDay({
      startTime: start,
      endTime: end,
      unpaidBreakMinutes: breakMinutes,
    });
    const patch = {
      dailyStartTime: start,
      dailyEndTime: end,
      unpaidBreakMinutes: breakMinutes == null || breakMinutes === '' ? '' : String(breakMinutes),
      standardWorkDays: days,
      standardDayShifts: buildShiftsFromDailyTimes(days, start, end),
    };
    if (paid != null) {
      patch.hoursPerDay = String(Math.max(1, Math.min(24, Math.round(paid))));
    }
    emit(patch);
  };

  const toggleDay = (day, checked) => {
    const next = checked
      ? [...(standardWorkDays || []), day].sort((a, b) => a - b)
      : (standardWorkDays || []).filter((d) => d !== day);
    syncHoursFromTimes({ days: next });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">Work schedule</h3>
          <p className="text-xs text-slate-500">
            Choose a common skilled-trades pattern like 4/10, then adjust days or hours if needed.
          </p>
        </div>
        {typeof onOpenCalendar === 'function' && (
          <button
            type="button"
            disabled={disabled}
            onClick={onOpenCalendar}
            className="rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Open calendar
          </button>
        )}
      </div>

      <div>
        <label className={labelClass} htmlFor="job-schedule-type">Schedule type</label>
        <select
          id="job-schedule-type"
          className={fieldClass}
          value={scheduleType || 'five_eight'}
          disabled={disabled}
          onChange={(e) => handleScheduleTypeChange(e.target.value)}
        >
          {SCHEDULE_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelClass}>Workdays</label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {WEEKDAY_OPTIONS.map((opt) => {
            const selected = (standardWorkDays || []).includes(opt.value);
            return (
              <label
                key={opt.value}
                className={`rounded border px-2 py-1.5 text-sm ${selected ? 'border-blue-400 bg-blue-50' : 'border-slate-200 bg-white'} ${disabled ? 'opacity-60' : ''}`}
              >
                <input
                  type="checkbox"
                  className="mr-2"
                  checked={selected}
                  disabled={disabled}
                  onChange={(e) => toggleDay(opt.value, e.target.checked)}
                />
                {opt.label}
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold text-slate-800 mb-1.5">Daily working hours</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelClass} htmlFor="job-daily-start">Start time</label>
            <input
              id="job-daily-start"
              type="time"
              className={fieldClass}
              value={dailyStartTime || ''}
              disabled={disabled}
              onChange={(e) => syncHoursFromTimes({ start: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="job-daily-end">End time</label>
            <input
              id="job-daily-end"
              type="time"
              className={fieldClass}
              value={dailyEndTime || ''}
              disabled={disabled}
              onChange={(e) => syncHoursFromTimes({ end: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="job-unpaid-break">Unpaid break (minutes)</label>
            <input
              id="job-unpaid-break"
              type="number"
              min="0"
              max="240"
              step="5"
              className={fieldClass}
              value={unpaidBreakMinutes ?? ''}
              disabled={disabled}
              placeholder="Optional"
              onChange={(e) => syncHoursFromTimes({ breakMinutes: e.target.value })}
            />
          </div>
        </div>
        <p className="text-xs text-slate-500 mt-1.5">
          Paid hours/day update automatically from start, end, and unpaid break.
          {hoursPerDay != null && hoursPerDay !== '' ? ` Currently ${hoursPerDay} paid hours/day.` : ''}
        </p>
      </div>

      {(live.summary || live.weeklyHours != null) && (
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Schedule summary</p>
          {live.badge && live.badge !== 'Custom' && (
            <p className="text-sm font-semibold text-slate-900 mb-0.5">
              {live.badge}
              {live.shortLabel ? ` (${live.shortLabel})` : ''}
            </p>
          )}
          {live.summary && <p className="text-sm text-slate-700">{live.summary}</p>}
          {live.twoWeekHours != null && (
            <p className="text-xs text-slate-500 mt-1">
              Two-week funding estimate at this weekly pattern: {live.twoWeekHours} paid hours.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default WorkScheduleFields;

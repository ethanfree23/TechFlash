import React from 'react';
import { formatJobWorkSchedule } from '../../utils/workSchedule';

/** Structured work-schedule block for detail, preview, and edit summary views. */
const WorkScheduleDetails = ({ job, className = '' }) => {
  const schedule = formatJobWorkSchedule(job);
  if (!schedule) return null;

  return (
    <div className={`rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 ${className}`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Work schedule</p>
      <p className="text-sm font-semibold text-slate-900">{schedule.title}</p>
      <dl className="mt-1.5 space-y-0.5 text-sm text-slate-700">
        {schedule.days && (
          <div className="flex gap-2">
            <dt className="text-slate-500 shrink-0">Days:</dt>
            <dd>{schedule.days}</dd>
          </div>
        )}
        {schedule.hours && (
          <div className="flex gap-2">
            <dt className="text-slate-500 shrink-0">Hours:</dt>
            <dd>{schedule.hours}</dd>
          </div>
        )}
        {schedule.weeklyPaidHours != null && (
          <div className="flex gap-2">
            <dt className="text-slate-500 shrink-0">Weekly paid hours:</dt>
            <dd>{schedule.weeklyPaidHours}</dd>
          </div>
        )}
      </dl>
      {!schedule.confirmed && (
        <p className="text-xs text-slate-500 mt-1.5">
          Schedule pattern was not set on this posting; showing working days and hours only.
        </p>
      )}
    </div>
  );
};

export default WorkScheduleDetails;

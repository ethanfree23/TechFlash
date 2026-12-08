import React from 'react';
import { scheduleBadgeForJob } from '../../utils/workSchedule';

const chip =
  'inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md border';

/** Compact schedule badge for job cards (e.g. "4/10"). Hidden when schedule type is unset. */
export const WorkScheduleBadge = ({ job, className = '' }) => {
  const badge = scheduleBadgeForJob(job);
  if (!badge || badge === 'Custom') return null;

  return (
    <span
      className={`${chip} text-slate-800 bg-slate-100/90 border-slate-200/80 ${className}`}
      title={job?.work_schedule_display?.short_label || `Work schedule ${badge}`}
    >
      {badge}
    </span>
  );
};

export default WorkScheduleBadge;

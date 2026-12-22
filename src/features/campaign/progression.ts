import { XPEvent } from '../gamification/types';

export const EXECUTION_XP_MILESTONES = [50, 100, 250, 500, 1000] as const;

export interface ExecutionXPMilestone {
  threshold: number;
  reachedAt: string | null;
}

export function getExecutionXPMilestones(events: XPEvent[]): ExecutionXPMilestone[] {
  const questEvents = events
    .filter((event) => event.type === 'daily-quest')
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  const reachedAt = new Map<number, string>();
  let totalXP = 0;

  for (const event of questEvents) {
    totalXP += event.amount;
    for (const threshold of EXECUTION_XP_MILESTONES) {
      if (totalXP >= threshold && !reachedAt.has(threshold)) {
        reachedAt.set(threshold, event.createdAt);
      }
    }
  }

  return EXECUTION_XP_MILESTONES.map((threshold) => ({
    threshold,
    reachedAt: reachedAt.get(threshold) ?? null,
  }));
}

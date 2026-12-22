import { describe, expect, it } from 'vitest';
import { XPEvent } from '../gamification/types';
import { getExecutionXPMilestones } from './progression';

function questEvent(id: string, amount: number, createdAt: string): XPEvent {
  return {
    id,
    date: createdAt.slice(0, 10),
    type: 'daily-quest',
    amount,
    streakLength: 0,
    description: 'Completed a quest',
    createdAt,
    sourceType: 'focus',
    sourceId: id,
  };
}

describe('execution XP milestones', () => {
  it('derives milestone dates from quest XP only and ignores event order', () => {
    const milestones = getExecutionXPMilestones([
      { ...questEvent('second', 30, '2026-12-22T10:00:00.000Z') },
      { ...questEvent('legacy', 500, '2026-12-21T09:00:00.000Z'), type: 'check-in-streak' },
      questEvent('first', 20, '2026-12-21T10:00:00.000Z'),
      questEvent('third', 10, '2026-12-23T10:00:00.000Z'),
    ]);

    expect(milestones).toEqual([
      { threshold: 50, reachedAt: '2026-12-22T10:00:00.000Z' },
      { threshold: 100, reachedAt: null },
      { threshold: 250, reachedAt: null },
      { threshold: 500, reachedAt: null },
      { threshold: 1000, reachedAt: null },
    ]);
  });
});

import { useState } from 'react';
import { StreakInputForm } from './StreakInputForm';
import { StreakHabitCard } from './StreakHabitCard';
import { useStreaksContext } from './StreakContext';
import { AnimatePresence } from 'motion/react';
import { useCampaignContext } from '../campaign/CampaignContext';

export function StreaksFeature() {
  const { habits, addHabit, updateRestDays, toggleToday, removeHabit, totalHabits, completedToday, scheduledToday, bestStreak } = useStreaksContext();
  const { activeCampaign, quests, recordQuestCompletion } = useCampaignContext();
  const [questError, setQuestError] = useState('');
  const [questMessage, setQuestMessage] = useState('');

  const handleToggleToday = (id: string) => {
    const habit = habits.find((candidate) => candidate.id === id);
    toggleToday(id);
    setQuestMessage('');
    setQuestError('');
    if (!habit || habit.todayIsRestDay || !activeCampaign) return;
    if (!quests.some((quest) => quest.sourceType === 'habit' && quest.sourceId === id)) return;
    if (habit.completedToday) {
      setQuestMessage('Habit completion undone. XP already earned today is kept.');
      return;
    }

    void recordQuestCompletion('habit', id, habit.name)
      .then(() => setQuestMessage('Campaign quest completed · +10 XP.'))
      .catch((error: unknown) => {
        console.error('Failed to award habit quest XP', error);
        setQuestError('The habit was completed, but its quest XP could not be saved.');
      });
  };

  return (
    <div className="streaks-feature space-y-6">
      <header className="feature-heading border-b border-white/10 pb-8">
        <p className="eyebrow">🔥 Streaks</p>
        <h2 className="page-title mt-4">Track your consistency.</h2>
        <p className="page-copy mt-4">
          Build momentum with a few habits. Mark them complete each day to keep your streak going.
        </p>
      </header>
      {questError ? <p role="alert" className="text-sm text-red-200">{questError}</p> : null}
      {questMessage ? <p role="status" aria-live="polite" className="text-sm text-zinc-300">{questMessage}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-[24px] border border-white/10 bg-[#060606]/90 p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-[20px] border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[11px] uppercase tracking-[0.32em] text-zinc-500">Total habits</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{totalHabits}</p>
              </div>
              <div className="rounded-[20px] border border-white/10 bg-white/5 p-4">
                <p className="text-[11px] uppercase tracking-[0.32em] text-zinc-400">Completed today</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{completedToday}/{scheduledToday}</p>
                {scheduledToday > 0 && (
                  <div className="mt-3 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-300"
                      style={{ width: `${(completedToday / scheduledToday) * 100}%` }}
                    />
                  </div>
                )}
                <p className="mt-2 text-xs text-zinc-500">{scheduledToday} scheduled today</p>
              </div>
              <div className="rounded-[20px] border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[11px] uppercase tracking-[0.32em] text-zinc-500">Best streak</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{bestStreak}</p>
              </div>
            </div>
          </section>

          <div className="space-y-4">
            {habits.length === 0 ? (
              <div className="rounded-[22px] border border-dashed border-white/10 bg-white/[0.03] p-6 text-sm text-zinc-400">
                Choose a habit you want to build. Start with something small and meaningful.
              </div>
            ) : (
              <div className="space-y-4">
                <AnimatePresence initial={false}>
                  {habits.map((habit) => (
                    <StreakHabitCard
                      key={habit.id}
                      habit={habit}
                      onToggleToday={handleToggleToday}
                      onUpdateRestDays={updateRestDays}
                      onRemove={removeHabit}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

        <StreakInputForm onCreate={addHabit} />
      </div>
    </div>
  );
}

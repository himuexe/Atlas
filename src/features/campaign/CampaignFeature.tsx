import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DarkSelect, SelectOption } from '../../components/ui/DarkSelect';
import { useFocus } from '../focus/FocusContext';
import { useGamificationContext } from '../gamification/GamificationContext';
import { useGoalsContext } from '../goals/GoalsContext';
import { useStreaksContext } from '../streaks/StreakContext';
import { getLocalDateKey } from '../streaks/utils';
import { useCampaignContext, MAX_CAMPAIGN_QUESTS } from './CampaignContext';
import { ActiveCampaign, ProofKind, QuestSourceType } from './types';
import { getExecutionXPMilestones } from './progression';

const proofKindLabels: Record<ProofKind, string> = {
  reflection: 'Reflection',
  result: 'Result',
  deliverable: 'Deliverable',
};

const proofKindOptions: SelectOption<ProofKind>[] = [
  { value: 'reflection', label: 'Reflection' },
  { value: 'result', label: 'Result' },
  { value: 'deliverable', label: 'Deliverable' },
];

const fieldClass = 'mt-2 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30';
const buttonClass = 'rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40';

export function CampaignFeature() {
  const { direction, activeCampaign, quests, proofs, isLoaded, loadError, saveDirection, saveCampaign, addQuest, removeQuest, recordQuestCompletion, addProof, removeProof } = useCampaignContext();
  const { goals, toggleMilestone } = useGoalsContext();
  const { items, toggleCompletion } = useFocus();
  const { habits, toggleToday } = useStreaksContext();
  const { level, xpEvents } = useGamificationContext();
  const executionMilestones = useMemo(() => getExecutionXPMilestones(xpEvents), [xpEvents]);

  const [visionDraft, setVisionDraft] = useState('');
  const [antiVisionDraft, setAntiVisionDraft] = useState('');
  const [campaignDraft, setCampaignDraft] = useState<ActiveCampaign>({
    startDate: getLocalDateKey(new Date()),
    targetDate: '',
    mainGoalId: '',
    bossMilestoneId: '',
    gameRules: '',
  });
  const [questSelection, setQuestSelection] = useState('');
  const [proofKind, setProofKind] = useState<ProofKind>('reflection');
  const [proofContent, setProofContent] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    if (!isLoaded) return;
    setVisionDraft(direction.vision);
    setAntiVisionDraft(direction.antiVision);
    setCampaignDraft(activeCampaign ?? {
      startDate: getLocalDateKey(new Date()),
      targetDate: '',
      mainGoalId: '',
      bossMilestoneId: '',
      gameRules: '',
    });
  }, [activeCampaign, direction, isLoaded]);

  const selectedGoal = goals.find((goal) => goal.id === campaignDraft.mainGoalId);
  const activeGoal = goals.find((goal) => goal.id === activeCampaign?.mainGoalId);
  const activeBoss = activeGoal?.milestones.find((milestone) => milestone.id === activeCampaign?.bossMilestoneId);
  const questOptions = useMemo(() => {
    const selectedSource = (sourceType: QuestSourceType, sourceId: string) =>
      quests.some((quest) => quest.sourceType === sourceType && quest.sourceId === sourceId);
    const options: SelectOption<string>[] = [{ value: '', label: 'Choose a Focus item or habit' }];
    items
      .filter((item) => !item.completed && !selectedSource('focus', item.id))
      .forEach((item) => options.push({ value: `focus:${item.id}`, label: `Focus · ${item.title}` }));
    habits
      .filter((habit) => !habit.completedToday && !habit.todayIsRestDay && !selectedSource('habit', habit.id))
      .forEach((habit) => options.push({ value: `habit:${habit.id}`, label: `Habit · ${habit.name}` }));
    return options;
  }, [habits, items, quests]);

  const runAction = async (action: () => Promise<void>, successMessage: string) => {
    setStatusMessage('');
    try {
      await action();
      setStatusMessage(successMessage);
    } catch (error) {
      console.error('Campaign action failed', error);
      setStatusMessage(error instanceof Error ? error.message : 'Could not save this campaign change.');
    }
  };

  const handleDirectionSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runAction(
      () => saveDirection({ vision: visionDraft.trim(), antiVision: antiVisionDraft.trim() }),
      'Personal direction saved.',
    );
  };

  const handleCampaignSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!campaignDraft.mainGoalId) {
      setStatusMessage('Choose a Main Quest from your existing Goals.');
      return;
    }
    if (!selectedGoal) {
      setStatusMessage('The selected Main Quest no longer exists. Choose another Goal.');
      return;
    }
    if (campaignDraft.targetDate && campaignDraft.targetDate < campaignDraft.startDate) {
      setStatusMessage('The target date must be on or after the campaign start date.');
      return;
    }

    void runAction(
      () => saveCampaign({
        ...campaignDraft,
        targetDate: campaignDraft.targetDate || undefined,
        bossMilestoneId: selectedGoal.milestones.some((milestone) => milestone.id === campaignDraft.bossMilestoneId)
          ? campaignDraft.bossMilestoneId
          : undefined,
      }),
      'Campaign saved.',
    );
  };

  const handleAddQuest = () => {
    const separator = questSelection.indexOf(':');
    if (separator < 0 || quests.length >= MAX_CAMPAIGN_QUESTS) return;
    const sourceType = questSelection.slice(0, separator);
    if (sourceType !== 'focus' && sourceType !== 'habit') return;
    const sourceId = questSelection.slice(separator + 1);
    void runAction(async () => {
      await addQuest(sourceType, sourceId);
      setQuestSelection('');
    }, 'Daily Quest added.');
  };

  const handleQuestToggle = async (quest: (typeof quests)[number]) => {
    if (quest.sourceType === 'focus') {
      const item = items.find((candidate) => candidate.id === quest.sourceId);
      if (!item) {
        throw new Error('This Focus item no longer exists. Remove the unavailable quest.');
      }
      toggleCompletion(item.id);
      if (!item.completed) {
        try {
          await recordQuestCompletion('focus', item.id, item.title);
        } catch (error) {
          console.error('Failed to record Focus quest XP', error);
          throw new Error('The Focus item was completed, but its quest XP could not be saved.');
        }
      }
      setStatusMessage(item.completed ? 'Focus item reopened. XP already earned is kept.' : 'Quest complete · +10 XP.');
      return;
    }

    const habit = habits.find((candidate) => candidate.id === quest.sourceId);
    if (!habit) {
      throw new Error('This habit no longer exists. Remove the unavailable quest.');
    }
    if (habit.todayIsRestDay) {
      throw new Error('This is a planned rest day; no quest completion is needed.');
    }
    toggleToday(habit.id);
    if (!habit.completedToday) {
      try {
        await recordQuestCompletion('habit', habit.id, habit.name);
      } catch (error) {
        console.error('Failed to record habit quest XP', error);
        throw new Error('The habit was completed, but its quest XP could not be saved.');
      }
      setStatusMessage('Quest complete · +10 XP.');
    } else {
      setStatusMessage('Habit completion undone. XP already earned is kept.');
    }
  };

  const handleProofSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!proofContent.trim()) return;
    void runAction(async () => {
      await addProof(proofKind, proofContent, activeGoal?.id, activeGoal?.title);
      setProofContent('');
    }, 'Proof of execution recorded.');
  };

  const handleEndCampaign = () => {
    if (!window.confirm('End the active campaign? Your proof records and existing goals will remain.')) return;
    void runAction(() => saveCampaign(null), 'Campaign ended. Your direction and proof history remain.');
  };

  const completedQuestCount = quests.filter((quest) => {
    if (quest.sourceType === 'focus') return items.some((item) => item.id === quest.sourceId && item.completed);
    return habits.some((habit) => habit.id === quest.sourceId && habit.completedToday);
  }).length;

  const goalOptions: SelectOption<string>[] = [
    { value: '', label: goals.length ? 'Choose a Main Quest' : 'Create a Goal first' },
    ...goals.map((goal) => ({ value: goal.id, label: goal.title })),
  ];
  const bossOptions: SelectOption<string>[] = [
    { value: '', label: 'No Boss Fight milestone selected' },
    ...(selectedGoal?.milestones ?? []).map((milestone) => ({ value: milestone.id, label: milestone.title })),
  ];

  if (!isLoaded) {
    return <p className="text-sm text-zinc-400">Loading campaign...</p>;
  }
  if (loadError) {
    return <p role="alert" className="rounded-2xl border border-red-400/20 bg-red-400/[0.04] p-5 text-sm text-red-200">{loadError}</p>;
  }

  return (
    <div className="campaign-feature space-y-8">
      <header className="feature-heading flex flex-wrap items-end justify-between gap-5 border-b border-white/10 pb-8">
        <div>
          <p className="eyebrow">Campaign</p>
          <h2 className="page-title mt-4">Move toward what matters.</h2>
          <p className="page-copy mt-4">Keep your direction visible, choose a few meaningful quests, and record evidence of progress.</p>
        </div>
        <div className="min-w-40 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
          <p className="text-[11px] uppercase tracking-[0.28em] text-zinc-500">Atlas level</p>
          <p className="mt-1 text-xl font-semibold text-white">Level {level.level}</p>
          <p className="mt-1 text-xs text-zinc-400">{level.totalXP} XP · {level.xpForNextLevel} to next level</p>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-signal" style={{ width: `${level.progressPercentage}%` }} />
          </div>
        </div>
      </header>

      <p role="status" aria-live="polite" className="min-h-5 text-sm text-zinc-400">{statusMessage}</p>

      <section className="rounded-[24px] border border-white/10 bg-[#060606]/90 p-5 sm:p-7">
        <div>
          <p className="eyebrow">Personal direction</p>
          <h3 className="mt-2 text-xl font-semibold text-white">Vision and Anti-Vision</h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">These are enduring reference points. They stay with you when one campaign ends and another begins.</p>
        </div>
        <form onSubmit={handleDirectionSubmit} className="mt-6 grid gap-5 lg:grid-cols-2">
          <label className="block text-sm font-medium text-zinc-300">
            Vision
            <textarea
              value={visionDraft}
              onChange={(event) => setVisionDraft(event.target.value)}
              rows={5}
              placeholder="What are you moving toward?"
              className={fieldClass}
            />
          </label>
          <label className="block text-sm font-medium text-zinc-300">
            Anti-Vision
            <textarea
              value={antiVisionDraft}
              onChange={(event) => setAntiVisionDraft(event.target.value)}
              rows={5}
              placeholder="What do you want to avoid becoming or drifting toward?"
              className={fieldClass}
            />
          </label>
          <div className="lg:col-span-2">
            <button type="submit" className={buttonClass}>Save direction</button>
          </div>
        </form>
      </section>

      <section className="rounded-[24px] border border-white/10 bg-[#060606]/90 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">{activeCampaign ? 'Active campaign' : 'Start a campaign'}</p>
            <h3 className="mt-2 text-xl font-semibold text-white">{activeGoal?.title ?? 'Choose your Main Quest'}</h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
              The Main Quest reuses a Goal. The Boss Fight is one of that Goal’s existing milestones, not a second tracker.
            </p>
            {activeCampaign ? (
              <p className="mt-3 text-xs text-zinc-500">
                {new Date(`${activeCampaign.startDate}T00:00:00`).toLocaleDateString()}
                {activeCampaign.targetDate ? ` – ${new Date(`${activeCampaign.targetDate}T00:00:00`).toLocaleDateString()}` : ' · No target date'}
              </p>
            ) : null}
          </div>
          {activeCampaign ? (
            <button type="button" onClick={handleEndCampaign} className={buttonClass}>End campaign</button>
          ) : null}
        </div>

        <form onSubmit={handleCampaignSubmit} className="mt-6 grid gap-5 lg:grid-cols-2">
          <label className="block text-sm font-medium text-zinc-300">
            Main Quest · existing Goal
            <div className="mt-2">
              <DarkSelect
                value={campaignDraft.mainGoalId}
                options={goalOptions}
                onChange={(mainGoalId) => setCampaignDraft((current) => ({ ...current, mainGoalId, bossMilestoneId: '' }))}
                labelledBy="campaign-main-quest-label"
              />
            </div>
            <span id="campaign-main-quest-label" className="sr-only">Main Quest · existing Goal</span>
          </label>

          <label className="block text-sm font-medium text-zinc-300">
            Boss Fight · difficult milestone
            <div className="mt-2">
              <DarkSelect
                value={campaignDraft.bossMilestoneId ?? ''}
                options={bossOptions}
                onChange={(bossMilestoneId) => setCampaignDraft((current) => ({ ...current, bossMilestoneId }))}
                labelledBy="campaign-boss-fight-label"
              />
            </div>
            <span id="campaign-boss-fight-label" className="sr-only">Boss Fight · difficult milestone</span>
          </label>

          <label className="block text-sm font-medium text-zinc-300">
            Campaign starts
            <input
              type="date"
              required
              value={campaignDraft.startDate}
              onChange={(event) => setCampaignDraft((current) => ({ ...current, startDate: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <label className="block text-sm font-medium text-zinc-300">
            Target date · optional
            <input
              type="date"
              value={campaignDraft.targetDate ?? ''}
              onChange={(event) => setCampaignDraft((current) => ({ ...current, targetDate: event.target.value }))}
              className={fieldClass}
            />
          </label>

          <label className="block text-sm font-medium text-zinc-300 lg:col-span-2">
            Game Rules · your personal guardrails
            <textarea
              value={campaignDraft.gameRules}
              onChange={(event) => setCampaignDraft((current) => ({ ...current, gameRules: event.target.value }))}
              rows={3}
              placeholder="For example: keep quests small; rest is part of the plan."
              className={fieldClass}
            />
            <span className="mt-2 block text-xs leading-5 text-zinc-500">Mechanics: each linked quest earns 10 XP once per eligible completion. XP is never removed; missed days carry no penalty.</span>
          </label>

          <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
            <button type="submit" disabled={!goals.length || !selectedGoal} className={buttonClass}>
              {activeCampaign ? 'Save campaign' : 'Begin campaign'}
            </button>
            {!goals.length ? <Link to="/goals" className="text-sm text-zinc-400 underline underline-offset-4">Create a Goal first</Link> : null}
            {activeCampaign?.targetDate ? <span className="text-xs text-zinc-500">Target: {new Date(`${activeCampaign.targetDate}T00:00:00`).toLocaleDateString()}</span> : null}
          </div>
        </form>
        {activeCampaign && activeBoss ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.25em] text-zinc-500">Boss Fight</p>
              <p className={`mt-1 text-sm font-medium ${activeBoss.completed ? 'text-zinc-500 line-through' : 'text-white'}`}>{activeBoss.title}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!activeGoal || !activeBoss) return;
                toggleMilestone(activeGoal.id, activeBoss.id);
                setStatusMessage(activeBoss.completed ? 'Boss Fight reopened.' : 'Boss Fight milestone completed.');
              }}
              className={buttonClass}
            >
              {activeBoss.completed ? 'Undo completion' : 'Mark complete'}
            </button>
          </div>
        ) : null}
      </section>

      {activeCampaign ? (
        <section className="rounded-[24px] border border-white/10 bg-[#060606]/90 p-5 sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Daily Quests</p>
                <h3 className="mt-2 text-xl font-semibold text-white">{completedQuestCount} of {quests.length} completed</h3>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">Choose up to {MAX_CAMPAIGN_QUESTS} Focus items or habits. Focus quests are one-time; selected habits recur on scheduled days.</p>
              </div>
              <div className="w-full sm:max-w-sm">
                <DarkSelect
                  value={questSelection}
                  options={questOptions}
                  onChange={setQuestSelection}
                  labelledBy="campaign-add-quest-label"
                />
                <span id="campaign-add-quest-label" className="sr-only">Choose a Focus item or habit for a Daily Quest</span>
              </div>
              <button
                type="button"
                onClick={handleAddQuest}
                disabled={!questSelection || quests.length >= MAX_CAMPAIGN_QUESTS}
                className={buttonClass}
              >
                Add quest
              </button>
            </div>

            {quests.length ? (
              <ul className="mt-6 space-y-3">
                {quests.map((quest) => {
                  const focusItem = quest.sourceType === 'focus' ? items.find((item) => item.id === quest.sourceId) : undefined;
                  const habit = quest.sourceType === 'habit' ? habits.find((item) => item.id === quest.sourceId) : undefined;
                  const title = focusItem?.title ?? habit?.name ?? 'Unavailable action';
                  const completed = focusItem?.completed ?? habit?.completedToday ?? false;
                  const isRestDay = habit?.todayIsRestDay ?? false;
                  return (
                    <li key={quest.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                      <div className="min-w-0">
                        <p className={`text-sm font-medium ${completed ? 'text-zinc-500 line-through' : 'text-white'}`}>{title}</p>
                        <p className="mt-1 text-xs text-zinc-500">{quest.sourceType === 'focus' ? 'Focus · one-time' : isRestDay ? 'Habit · planned rest day' : 'Habit · recurring'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {focusItem || habit ? (
                          <button
                            type="button"
                            onClick={() => void runAction(() => handleQuestToggle(quest), 'Quest updated.')}
                            disabled={isRestDay}
                            className={buttonClass}
                          >
                            {isRestDay ? 'Rest day' : completed ? 'Undo' : 'Complete · +10 XP'}
                          </button>
                        ) : null}
                        <button type="button" onClick={() => void runAction(() => removeQuest(quest.id), 'Quest removed.')} className={buttonClass}>Remove</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-6 rounded-2xl border border-dashed border-white/10 p-5 text-sm text-zinc-400">Add one meaningful action from Focus or Streaks. You can keep the list small.</p>
            )}
          </section>
      ) : (
        <section className="rounded-[24px] border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm leading-6 text-zinc-400">
          Save a Main Quest to activate Daily Quests. Proof of Execution and personal direction remain available without an active campaign.
        </section>
      )}

      <section className="rounded-[24px] border border-white/10 bg-[#060606]/90 p-5 sm:p-7">
        <div>
          <p className="eyebrow">Proof of Execution</p>
          <h3 className="mt-2 text-xl font-semibold text-white">Keep evidence of meaningful progress.</h3>
          <p className="mt-2 text-sm leading-6 text-zinc-400">
            {activeGoal
              ? `Records are linked to ${activeGoal.title} and remain available when the campaign ends.`
              : 'Record a reflection, result, or deliverable. Past proof remains available between campaigns.'}
          </p>
        </div>
        <form onSubmit={handleProofSubmit} className="mt-5 grid gap-4">
          <div className="max-w-sm">
            <DarkSelect
              value={proofKind}
              options={proofKindOptions}
              onChange={setProofKind}
              labelledBy="campaign-proof-kind-label"
            />
            <span id="campaign-proof-kind-label" className="sr-only">Proof type</span>
          </div>
          <label className="block text-sm font-medium text-zinc-300">
            What did you do, produce, or learn?
            <textarea
              value={proofContent}
              onChange={(event) => setProofContent(event.target.value)}
              rows={3}
              required
              placeholder="A short reflection, measurable result, or completed deliverable."
              className={fieldClass}
            />
          </label>
          <div>
            <button type="submit" disabled={!proofContent.trim()} className={buttonClass}>Record proof</button>
          </div>
        </form>
        {proofs.length ? (
          <ol className="mt-6 space-y-3">
            {proofs.map((proof) => (
              <li key={proof.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.25em] text-zinc-500">{proofKindLabels[proof.kind]} · {new Date(proof.createdAt).toLocaleDateString()}</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-200">{proof.content}</p>
                    {proof.goalTitle ? <p className="mt-2 text-xs text-zinc-500">Main Quest: {proof.goalTitle}</p> : null}
                  </div>
                  <button type="button" onClick={() => void runAction(() => removeProof(proof.id), 'Proof removed.')} className={buttonClass}>Remove</button>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-5 text-sm text-zinc-500">No proof recorded yet. Add it when there is something meaningful to preserve.</p>
        )}
      </section>

      <section className="rounded-[24px] border border-white/10 bg-white/[0.02] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Recent execution</p>
            <h3 className="mt-2 text-lg font-semibold text-white">Your XP is a record of completed quests.</h3>
          </div>
          <p className="text-xs text-zinc-500">{xpEvents.length} recorded events · no XP loss</p>
        </div>
        {xpEvents.length ? (
          <ul className="mt-4 space-y-2">
            {xpEvents.slice(0, 5).map((event) => (
              <li key={event.id} className="flex flex-wrap justify-between gap-2 border-t border-white/[0.07] pt-3 text-sm">
                <span className="text-zinc-300">{event.description}</span>
                <span className="text-zinc-400">+{event.amount} XP · {new Date(event.createdAt).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-zinc-500">Completing a selected quest records its XP here.</p>
        )}
        <div className="mt-6 border-t border-white/[0.08] pt-5">
          <p className="text-[11px] uppercase tracking-[0.28em] text-zinc-500">Execution milestones</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {executionMilestones.map((milestone) => (
              <li key={milestone.threshold} className={`rounded-2xl border px-3 py-3 ${milestone.reachedAt ? 'border-white/15 bg-white/[0.06]' : 'border-white/[0.07] bg-white/[0.02]'}`}>
                <p className="text-sm font-medium text-zinc-200">{milestone.threshold} quest XP</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {milestone.reachedAt
                    ? `Reached ${new Date(milestone.reachedAt).toLocaleDateString()}`
                    : 'Ahead'}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

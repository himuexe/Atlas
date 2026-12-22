import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  addCampaignQuestToDB,
  addExecutionProofToDB,
  clearCampaignData,
  getActiveCampaignFromDB,
  getCampaignDirectionFromDB,
  getCampaignQuestsFromDB,
  getExecutionProofsFromDB,
  removeCampaignQuestFromDB,
  removeExecutionProofFromDB,
  saveActiveCampaignInDB,
  saveCampaignDirectionInDB,
} from '../../lib/persistence/sqlite';
import {
  ActiveCampaign,
  CampaignDirection,
  CampaignQuest,
  ExecutionProof,
  ProofKind,
  QuestSourceType,
} from './types';
import { useGamificationContext } from '../gamification/GamificationContext';

interface CampaignContextValue {
  direction: CampaignDirection;
  activeCampaign: ActiveCampaign | null;
  quests: CampaignQuest[];
  proofs: ExecutionProof[];
  isLoaded: boolean;
  loadError: string | null;
  saveDirection: (direction: CampaignDirection) => Promise<void>;
  saveCampaign: (campaign: ActiveCampaign | null) => Promise<void>;
  addQuest: (sourceType: QuestSourceType, sourceId: string) => Promise<void>;
  removeQuest: (id: string) => Promise<void>;
  recordQuestCompletion: (sourceType: QuestSourceType, sourceId: string, title: string) => Promise<void>;
  addProof: (kind: ProofKind, content: string, goalId?: string, goalTitle?: string) => Promise<void>;
  removeProof: (id: string) => Promise<void>;
  reset: () => Promise<void>;
}

const CampaignContext = createContext<CampaignContextValue | null>(null);

const MAX_CAMPAIGN_QUESTS = 3;

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function CampaignProvider({ children }: { children: ReactNode }) {
  const { awardDailyQuestXP } = useGamificationContext();
  const [direction, setDirection] = useState<CampaignDirection>({ vision: '', antiVision: '' });
  const [activeCampaign, setActiveCampaign] = useState<ActiveCampaign | null>(null);
  const [quests, setQuests] = useState<CampaignQuest[]>([]);
  const [proofs, setProofs] = useState<ExecutionProof[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    void Promise.all([
      getCampaignDirectionFromDB(),
      getActiveCampaignFromDB(),
      getCampaignQuestsFromDB(),
      getExecutionProofsFromDB(),
    ]).then(([savedDirection, savedCampaign, savedQuests, savedProofs]) => {
      if (!mounted) return;
      setDirection(savedDirection);
      setActiveCampaign(savedCampaign);
      setQuests(savedQuests);
      setProofs(savedProofs);
      setIsLoaded(true);
    }).catch((error: unknown) => {
      console.error('Failed to load campaign data', error);
      if (mounted) {
        setLoadError('Campaign data could not be loaded. Check the browser storage and reload Atlas.');
        setIsLoaded(true);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  const saveDirection = useCallback(async (nextDirection: CampaignDirection) => {
    await saveCampaignDirectionInDB(nextDirection);
    setDirection(nextDirection);
  }, []);

  const saveCampaign = useCallback(async (campaign: ActiveCampaign | null) => {
    await saveActiveCampaignInDB(campaign);
    if (!campaign) {
      setQuests([]);
    }
    setActiveCampaign(campaign);
  }, []);

  const addQuest = useCallback(async (sourceType: QuestSourceType, sourceId: string) => {
    if (quests.length >= MAX_CAMPAIGN_QUESTS) {
      throw new Error(`Choose no more than ${MAX_CAMPAIGN_QUESTS} daily quests.`);
    }

    const quest: CampaignQuest = {
      id: createId('quest'),
      sourceType,
      sourceId,
      createdAt: new Date().toISOString(),
    };
    if (await addCampaignQuestToDB(quest)) {
      setQuests((current) => [...current, quest]);
    }
  }, [quests.length]);

  const removeQuest = useCallback(async (id: string) => {
    await removeCampaignQuestFromDB(id);
    setQuests((current) => current.filter((quest) => quest.id !== id));
  }, []);

  const recordQuestCompletion = useCallback(async (
    sourceType: QuestSourceType,
    sourceId: string,
    title: string,
  ) => {
    if (activeCampaign && quests.some((quest) => quest.sourceType === sourceType && quest.sourceId === sourceId)) {
      await awardDailyQuestXP(sourceType, sourceId, title);
    }
  }, [activeCampaign, awardDailyQuestXP, quests]);

  const addProof = useCallback(async (
    kind: ProofKind,
    content: string,
    goalId?: string,
    goalTitle?: string,
  ) => {
    const proof: ExecutionProof = {
      id: createId('proof'),
      kind,
      content: content.trim(),
      createdAt: new Date().toISOString(),
      goalId,
      goalTitle,
    };
    await addExecutionProofToDB(proof);
    setProofs((current) => [proof, ...current]);
  }, []);

  const removeProof = useCallback(async (id: string) => {
    await removeExecutionProofFromDB(id);
    setProofs((current) => current.filter((proof) => proof.id !== id));
  }, []);

  const reset = useCallback(async () => {
    await clearCampaignData();
    setDirection({ vision: '', antiVision: '' });
    setActiveCampaign(null);
    setQuests([]);
    setProofs([]);
  }, []);

  return (
    <CampaignContext.Provider
      value={{
        direction,
        activeCampaign,
        quests,
        proofs,
        isLoaded,
        loadError,
        saveDirection,
        saveCampaign,
        addQuest,
        removeQuest,
        recordQuestCompletion,
        addProof,
        removeProof,
        reset,
      }}
    >
      {children}
    </CampaignContext.Provider>
  );
}

export function useCampaignContext() {
  const context = useContext(CampaignContext);
  if (!context) {
    throw new Error('useCampaignContext must be used within CampaignProvider');
  }
  return context;
}

export { MAX_CAMPAIGN_QUESTS };

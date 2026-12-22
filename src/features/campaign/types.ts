export interface CampaignDirection {
  vision: string;
  antiVision: string;
}

export interface ActiveCampaign {
  startDate: string;
  targetDate?: string;
  mainGoalId: string;
  bossMilestoneId?: string;
  gameRules: string;
}

export type QuestSourceType = 'focus' | 'habit';

export interface CampaignQuest {
  id: string;
  sourceType: QuestSourceType;
  sourceId: string;
  createdAt: string;
}

export type ProofKind = 'reflection' | 'result' | 'deliverable';

export interface ExecutionProof {
  id: string;
  kind: ProofKind;
  content: string;
  createdAt: string;
  goalId?: string;
  goalTitle?: string;
}

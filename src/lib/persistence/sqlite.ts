import initSqlJs from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { get, set } from 'idb-keyval';
import type { HealthMetricEntry, HealthMetricKey, HealthSnapshot } from '../../features/health/types';

const DB_KEY = 'atlas.sqlite';
const SAVE_DEBOUNCE_MS = 500;
const WATER_BOTTLES_MIGRATION_KEY = 'health-water-unit-bottles-v1';

let SQL: any = null;
let db: any = null;
let saveTimer: number | null = null;
let initialized = false;
let initializationPromise: Promise<void> | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  mood TEXT,
  energy TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS health_state (
  id TEXT PRIMARY KEY,
  weight REAL,
  water REAL,
  sleep REAL,
  workout REAL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS health_metric_entries (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  metric TEXT NOT NULL CHECK (metric IN ('weight', 'water', 'sleep', 'workout')),
  value REAL,
  observedAt TEXT,
  enteredAt TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('user', 'legacy-baseline')),
  CHECK (origin <> 'user' OR observedAt IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_health_metric_history
  ON health_metric_entries(metric, observedAt DESC, sequence DESC);

CREATE TABLE IF NOT EXISTS streak_habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  history TEXT NOT NULL,
  restDays TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS visit_days (
  date TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS savings_entries (
  id TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS goal_milestones (
  id TEXT PRIMARY KEY,
  goalId TEXT NOT NULL,
  title TEXT NOT NULL,
  position INTEGER NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  completedAt TEXT,
  FOREIGN KEY (goalId) REFERENCES goals(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_goal_milestones_goalId_position
  ON goal_milestones(goalId, position);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS check_ins (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL UNIQUE,
  mood TEXT NOT NULL,
  energy TEXT NOT NULL,
  intention TEXT NOT NULL,
  win TEXT NOT NULL,
  reflection TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS xp_events (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  streakLength INTEGER NOT NULL,
  description TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  sourceType TEXT,
  sourceId TEXT
);

CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  threshold INTEGER NOT NULL,
  unlockedAt TEXT,
  description TEXT NOT NULL,
  UNIQUE(type, threshold)
);

CREATE TABLE IF NOT EXISTS campaign_quests (
  id TEXT PRIMARY KEY,
  sourceType TEXT NOT NULL CHECK (sourceType IN ('focus', 'habit')),
  sourceId TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  UNIQUE(sourceType, sourceId)
);

CREATE TABLE IF NOT EXISTS campaign_proofs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('reflection', 'result', 'deliverable')),
  content TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  goalId TEXT,
  goalTitle TEXT
);
`;

function scheduleSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
  }
  saveTimer = window.setTimeout(() => {
    saveImmediate().catch((err) => console.error('Failed to save DB:', err));
  }, SAVE_DEBOUNCE_MS);
}

async function saveImmediate() {
  if (!db) return;
  const data = db.export(); // Uint8Array
  await set(DB_KEY, data);
}

export async function flushDatabaseSave(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  await saveImmediate();
}

export async function initDatabase() {
  if (initialized) return;
  if (initializationPromise) return initializationPromise;

  initializationPromise = initializeDatabase();
  try {
    await initializationPromise;
  } finally {
    initializationPromise = null;
  }
}

async function initializeDatabase() {
  // Lazy load sql.js and initialize DB from IndexedDB or create new one.
  if (!SQL) {
    SQL = await (initSqlJs as any)({ locateFile: () => sqlWasmUrl });
  }

  const existing = await get(DB_KEY);
  if (existing) {
    const bytes = existing instanceof Uint8Array ? existing : new Uint8Array(existing as ArrayBuffer);
    db = new SQL.Database(bytes);
  } else {
    db = new SQL.Database();
  }

  ensureSchema();
  await saveImmediate();

  initialized = true;
}

function execAll(stmt: string, params: any[] = []) {
  if (!db) throw new Error('DB not initialized');
  db.run(stmt, params);
}

function getTableColumns(tableName: string) {
  if (!db) throw new Error('DB not initialized');
  const res = db.exec(`PRAGMA table_info(${tableName});`);
  if (!res || res.length === 0) return [];
  return res[0].values.map((row: any[]) => row[1]);
}

function ensureSchema() {
  if (!db) throw new Error('DB not initialized');

  db.run('PRAGMA foreign_keys = ON;');
  db.run(SCHEMA);

  const journalColumns = getTableColumns('journal_entries');
  if (!journalColumns.includes('mood')) {
    db.run('ALTER TABLE journal_entries ADD COLUMN mood TEXT;');
  }
  if (!journalColumns.includes('energy')) {
    db.run('ALTER TABLE journal_entries ADD COLUMN energy TEXT;');
  }

  const focusColumns = getTableColumns('focus_items');
  if (!focusColumns.includes('note')) {
    db.run('ALTER TABLE focus_items ADD COLUMN note TEXT;');
  }

  const savingsColumns = getTableColumns('savings_entries');
  if (!savingsColumns.includes('category')) {
    db.run("ALTER TABLE savings_entries ADD COLUMN category TEXT NOT NULL DEFAULT 'savings';");
  }

  const streakColumns = getTableColumns('streak_habits');
  if (!streakColumns.includes('restDays')) {
    db.run("ALTER TABLE streak_habits ADD COLUMN restDays TEXT NOT NULL DEFAULT '[]';");
  }

  const xpColumns = getTableColumns('xp_events');
  if (!xpColumns.includes('sourceType')) {
    db.run('ALTER TABLE xp_events ADD COLUMN sourceType TEXT;');
  }
  if (!xpColumns.includes('sourceId')) {
    db.run('ALTER TABLE xp_events ADD COLUMN sourceId TEXT;');
  }
  db.run(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_events_focus_source
      ON xp_events(sourceType, sourceId)
      WHERE sourceType = 'focus' AND sourceId IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_events_habit_source_date
      ON xp_events(sourceType, sourceId, date)
      WHERE sourceType = 'habit' AND sourceId IS NOT NULL;
  `);

  const waterUnitMigration = queryRows('SELECT value FROM settings WHERE key = ? LIMIT 1;', [WATER_BOTTLES_MIGRATION_KEY]);
  if (waterUnitMigration.length === 0) {
    const legacyWaterValue = queryRows('SELECT water FROM health_state WHERE id = ? LIMIT 1;', ['current']);
    if (legacyWaterValue.length > 0 && legacyWaterValue[0].water !== null) {
      db.run('UPDATE health_state SET water = NULL WHERE id = ?;', ['current']);
    }
    db.run('INSERT INTO settings (key, value) VALUES (?, ?);', [WATER_BOTTLES_MIGRATION_KEY, 'bottles-750ml']);
  }
}

function queryRows(stmt: string, params: any[] = []) {
  if (!db) throw new Error('DB not initialized');
  const res = db.exec(stmt, params);
  if (!res || res.length === 0) return [];

  const { columns, values } = res[0];
  return values.map((row: any[]) => {
    const out: Record<string, any> = {};
    columns.forEach((col: string, idx: number) => {
      out[col] = row[idx];
    });
    return out;
  });
}

// Journal helpers
export async function getJournalEntriesFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, content, mood, energy, createdAt FROM journal_entries ORDER BY createdAt DESC');
  return rows.map((r: any) => ({
    id: r.id,
    content: r.content,
    mood: r.mood ?? undefined,
    energy: r.energy ?? undefined,
    createdAt: r.createdAt,
  }));
}

export async function addJournalEntryToDB(entry: { id: string; content: string; mood?: string; energy?: string; createdAt: string }) {
  await initDatabase();
  execAll(
    'INSERT OR REPLACE INTO journal_entries (id, content, mood, energy, createdAt) VALUES (?, ?, ?, ?, ?);',
    [entry.id, entry.content, entry.mood ?? null, entry.energy ?? null, entry.createdAt],
  );
  scheduleSave();
}

export async function removeJournalEntryFromDB(id: string) {
  await initDatabase();
  execAll('DELETE FROM journal_entries WHERE id = ?;', [id]);
  scheduleSave();
}

export async function clearJournalEntries() {
  await initDatabase();
  execAll('DELETE FROM journal_entries;');
  scheduleSave();
}

// Focus helpers
export async function getFocusItemsFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, title, note, completed, createdAt FROM focus_items ORDER BY createdAt DESC');
  return rows.map((row: any) => ({
    id: row.id,
    title: row.title,
    note: row.note ?? undefined,
    completed: Boolean(row.completed),
    createdAt: row.createdAt,
  }));
}

export async function replaceFocusItemsInDB(items: Array<{ id: string; title: string; note?: string; completed: boolean; createdAt: string }>) {
  await initDatabase();
  execAll('DELETE FROM focus_items;');
  for (const item of items) {
    execAll(
      'INSERT OR REPLACE INTO focus_items (id, title, note, completed, createdAt) VALUES (?, ?, ?, ?, ?);',
      [item.id, item.title, item.note ?? null, item.completed ? 1 : 0, item.createdAt],
    );
  }
  scheduleSave();
}

// Health helpers
export async function getHealthSnapshotFromDB(): Promise<{
  health: HealthSnapshot;
  lastUpdated: string;
} | null> {
  await initDatabase();
  const rows = queryRows('SELECT weight, water, sleep, workout, updatedAt FROM health_state WHERE id = ? LIMIT 1;', ['current']);
  const row = rows[0] as Record<string, any> | undefined;
  if (!row) return null;
  return {
    health: {
      weight: row?.weight === null || row?.weight === undefined ? null : Number(row.weight),
      water: row?.water === null || row?.water === undefined ? null : Number(row.water),
      sleep: row?.sleep === null || row?.sleep === undefined ? null : Number(row.sleep),
      workout: row?.workout === null || row?.workout === undefined ? null : Number(row.workout),
    },
    lastUpdated: row.updatedAt,
  };
}

export async function getHealthMetricEntriesFromDB(): Promise<HealthMetricEntry[]> {
  await initDatabase();
  return queryRows('SELECT * FROM health_metric_entries ORDER BY observedAt DESC, sequence DESC;').map((entry: Record<string, any>) => ({
    id: String(entry.id),
    metric: entry.metric as HealthMetricKey,
    value: entry.value === null ? null : Number(entry.value),
    observedAt: entry.observedAt ?? null,
    enteredAt: String(entry.enteredAt),
    origin: entry.origin as HealthMetricEntry['origin'],
  }));
}

export async function recordHealthMetricInDB(metric: HealthMetricKey, value: number | null, observedAt: string): Promise<void> {
  if (!Number.isFinite(Date.parse(observedAt)) || (value !== null && !Number.isFinite(value))) {
    throw new Error('Health metric entry is invalid.');
  }
  await initDatabase();
  const enteredAt = new Date().toISOString();
  execAll(
    `INSERT INTO health_metric_entries (id, metric, value, observedAt, enteredAt, origin)
     VALUES (?, ?, ?, ?, ?, 'user');`,
    [`health.${metric}.${crypto.randomUUID()}`, metric, value, observedAt, enteredAt],
  );
  execAll(
    'INSERT OR REPLACE INTO health_state (id, weight, water, sleep, workout, updatedAt) VALUES (?, ?, ?, ?, ?, ?);',
    [
      'current',
      metric === 'weight' ? value : (await getHealthSnapshotFromDB())?.health.weight ?? null,
      metric === 'water' ? value : (await getHealthSnapshotFromDB())?.health.water ?? null,
      metric === 'sleep' ? value : (await getHealthSnapshotFromDB())?.health.sleep ?? null,
      metric === 'workout' ? value : (await getHealthSnapshotFromDB())?.health.workout ?? null,
      observedAt,
    ],
  );
  scheduleSave();
}

export async function replaceHealthSnapshotInDB(
  health: { weight: number | null; water: number | null; sleep: number | null; workout: number | null },
  lastUpdated: string,
) {
  await initDatabase();
  execAll(
    'INSERT OR REPLACE INTO health_state (id, weight, water, sleep, workout, updatedAt) VALUES (?, ?, ?, ?, ?, ?);',
    ['current', health.weight, health.water, health.sleep, health.workout, lastUpdated],
  );
  scheduleSave();
}

export async function clearHealthSnapshot() {
  await initDatabase();
  execAll('DELETE FROM health_metric_entries;');
  execAll('DELETE FROM health_state;');
  scheduleSave();
}

// Streak helpers
export async function getStreakHabitsFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, name, history, restDays, createdAt FROM streak_habits ORDER BY createdAt DESC');
  return rows.map((row: any) => ({
    id: row.id,
    name: row.name,
    history: JSON.parse(row.history),
    restDays: JSON.parse(row.restDays || '[]'),
    createdAt: row.createdAt,
  }));
}

export async function replaceStreakHabitsInDB(habits: Array<{ id: string; name: string; history: string[]; restDays: number[]; createdAt: string }>) {
  await initDatabase();
  execAll('DELETE FROM streak_habits;');
  for (const habit of habits) {
    execAll(
      'INSERT OR REPLACE INTO streak_habits (id, name, history, restDays, createdAt) VALUES (?, ?, ?, ?, ?);',
      [habit.id, habit.name, JSON.stringify(habit.history), JSON.stringify(habit.restDays), habit.createdAt],
    );
  }
  scheduleSave();
}

export async function recordVisitDayInDB(date: string) {
  await initDatabase();
  execAll('INSERT OR IGNORE INTO visit_days (date) VALUES (?);', [date]);
  scheduleSave();
}

export async function getVisitDaysFromDB(): Promise<string[]> {
  await initDatabase();
  return queryRows('SELECT date FROM visit_days ORDER BY date ASC').map((row: any) => String(row.date));
}

export async function clearVisitDays() {
  await initDatabase();
  execAll('DELETE FROM visit_days;');
  scheduleSave();
}

// Savings helpers
export async function getSavingsEntriesFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, amount, description, category, createdAt FROM savings_entries ORDER BY createdAt DESC');
  return rows.map((row: any) => ({
    id: row.id,
    amount: Number(row.amount),
    description: row.description,
    category: row.category as 'income' | 'expense' | 'savings',
    createdAt: row.createdAt,
  }));
}

export async function replaceSavingsEntriesInDB(entries: Array<{ id: string; amount: number; description: string; category: 'income' | 'expense' | 'savings'; createdAt: string }>) {
  await initDatabase();
  execAll('DELETE FROM savings_entries;');
  for (const entry of entries) {
    execAll(
      'INSERT OR REPLACE INTO savings_entries (id, amount, description, category, createdAt) VALUES (?, ?, ?, ?, ?);',
      [entry.id, entry.amount, entry.description, entry.category, entry.createdAt],
    );
  }
  scheduleSave();
}

// Goals helpers
export async function getGoalsFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, title, note, completed, createdAt FROM goals ORDER BY createdAt DESC');
  return rows.map((row: any) => ({
    id: row.id,
    title: row.title,
    note: row.note ?? undefined,
    completed: Boolean(row.completed),
    createdAt: row.createdAt,
  }));
}

export async function replaceGoalsInDB(goals: Array<{ id: string; title: string; note?: string; completed: boolean; createdAt: string }>) {
  await initDatabase();
  execAll('DELETE FROM goal_milestones;');
  execAll('DELETE FROM goals;');
  for (const goal of goals) {
    execAll(
      'INSERT OR REPLACE INTO goals (id, title, note, completed, createdAt) VALUES (?, ?, ?, ?, ?);',
      [goal.id, goal.title, goal.note ?? null, goal.completed ? 1 : 0, goal.createdAt],
    );
  }
  scheduleSave();
}

export async function saveGoalInDB(goal: { id: string; title: string; note?: string; completed: boolean; createdAt: string }) {
  await initDatabase();
  execAll(
    `INSERT INTO goals (id, title, note, completed, createdAt) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       note = excluded.note,
       completed = excluded.completed,
       createdAt = excluded.createdAt;`,
    [goal.id, goal.title, goal.note ?? null, goal.completed ? 1 : 0, goal.createdAt],
  );
  scheduleSave();
}

export async function deleteGoalFromDB(goalId: string) {
  await initDatabase();
  execAll('DELETE FROM goal_milestones WHERE goalId = ?;', [goalId]);
  execAll('DELETE FROM goals WHERE id = ?;', [goalId]);
  scheduleSave();
}

export async function getGoalMilestonesFromDB(): Promise<Array<{
  id: string;
  goalId: string;
  title: string;
  position: number;
  completed: boolean;
  createdAt: string;
  completedAt?: string;
}>> {
  await initDatabase();
  const rows = queryRows('SELECT id, goalId, title, position, completed, createdAt, completedAt FROM goal_milestones ORDER BY goalId, position;');
  return rows.map((row: any) => ({
    id: row.id,
    goalId: row.goalId,
    title: row.title,
    position: Number(row.position),
    completed: Boolean(row.completed),
    createdAt: row.createdAt,
    completedAt: row.completedAt ?? undefined,
  }));
}

export async function replaceGoalMilestonesInDB(goalId: string, milestones: Array<{
  id: string;
  goalId: string;
  title: string;
  position: number;
  completed: boolean;
  createdAt: string;
  completedAt?: string;
}>) {
  await initDatabase();
  execAll('DELETE FROM goal_milestones WHERE goalId = ?;', [goalId]);
  for (const milestone of milestones) {
    execAll(
      'INSERT INTO goal_milestones (id, goalId, title, position, completed, createdAt, completedAt) VALUES (?, ?, ?, ?, ?, ?, ?);',
      [milestone.id, goalId, milestone.title, milestone.position, milestone.completed ? 1 : 0, milestone.createdAt, milestone.completedAt ?? null],
    );
  }
  scheduleSave();
}

// Notes helpers
export async function getNotesFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, title, content, createdAt FROM notes ORDER BY createdAt DESC');
  return rows.map((row: any) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: row.createdAt,
  }));
}

export async function replaceNotesInDB(notes: Array<{ id: string; title: string; content: string; createdAt: string }>) {
  await initDatabase();
  execAll('DELETE FROM notes;');
  for (const note of notes) {
    execAll(
      'INSERT OR REPLACE INTO notes (id, title, content, createdAt) VALUES (?, ?, ?, ?);',
      [note.id, note.title, note.content, note.createdAt],
    );
  }
  scheduleSave();
}

// Settings helpers
export async function getSettingFromDB(key: string) {
  await initDatabase();
  const rows = queryRows('SELECT value FROM settings WHERE key = ? LIMIT 1;', [key]);
  return rows.length > 0 ? String(rows[0].value) : null;
}

export async function setSettingInDB(key: string, value: string) {
  await initDatabase();
  execAll('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?);', [key, value]);
  scheduleSave();
}

export async function removeSettingFromDB(key: string) {
  await initDatabase();
  execAll('DELETE FROM settings WHERE key = ?;', [key]);
  scheduleSave();
}

const CAMPAIGN_DIRECTION_KEY = 'campaign-direction';
const ACTIVE_CAMPAIGN_KEY = 'active-campaign';

export async function getCampaignDirectionFromDB() {
  const value = await getSettingFromDB(CAMPAIGN_DIRECTION_KEY);
  return value
    ? JSON.parse(value) as { vision: string; antiVision: string }
    : { vision: '', antiVision: '' };
}

export async function saveCampaignDirectionInDB(direction: { vision: string; antiVision: string }) {
  await setSettingInDB(CAMPAIGN_DIRECTION_KEY, JSON.stringify(direction));
}

export async function getActiveCampaignFromDB() {
  const value = await getSettingFromDB(ACTIVE_CAMPAIGN_KEY);
  return value
    ? JSON.parse(value) as {
      startDate: string;
      targetDate?: string;
      mainGoalId: string;
      bossMilestoneId?: string;
      gameRules: string;
    } | null
    : null;
}

export async function saveActiveCampaignInDB(campaign: {
  startDate: string;
  targetDate?: string;
  mainGoalId: string;
  bossMilestoneId?: string;
  gameRules: string;
} | null) {
  if (campaign) {
    await setSettingInDB(ACTIVE_CAMPAIGN_KEY, JSON.stringify(campaign));
  } else {
    await initDatabase();
    db.run('BEGIN TRANSACTION;');
    try {
      execAll('DELETE FROM campaign_quests;');
      execAll('DELETE FROM settings WHERE key = ?;', [ACTIVE_CAMPAIGN_KEY]);
      db.run('COMMIT;');
      scheduleSave();
    } catch (error) {
      db.run('ROLLBACK;');
      throw error;
    }
  }
}

export async function getCampaignQuestsFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, sourceType, sourceId, createdAt FROM campaign_quests ORDER BY createdAt ASC;');
  return rows.map((row: any) => ({
    id: row.id,
    sourceType: row.sourceType as 'focus' | 'habit',
    sourceId: row.sourceId,
    createdAt: row.createdAt,
  }));
}

export async function addCampaignQuestToDB(quest: {
  id: string;
  sourceType: 'focus' | 'habit';
  sourceId: string;
  createdAt: string;
}) {
  await initDatabase();
  execAll(
    'INSERT OR IGNORE INTO campaign_quests (id, sourceType, sourceId, createdAt) VALUES (?, ?, ?, ?);',
    [quest.id, quest.sourceType, quest.sourceId, quest.createdAt],
  );
  const inserted = db.getRowsModified() > 0;
  scheduleSave();
  return inserted;
}

export async function removeCampaignQuestFromDB(id: string) {
  await initDatabase();
  execAll('DELETE FROM campaign_quests WHERE id = ?;', [id]);
  scheduleSave();
}

export async function getExecutionProofsFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, kind, content, createdAt, goalId, goalTitle FROM campaign_proofs ORDER BY createdAt DESC;');
  return rows.map((row: any) => ({
    id: row.id,
    kind: row.kind as 'reflection' | 'result' | 'deliverable',
    content: row.content,
    createdAt: row.createdAt,
    goalId: row.goalId ?? undefined,
    goalTitle: row.goalTitle ?? undefined,
  }));
}

export async function addExecutionProofToDB(proof: {
  id: string;
  kind: 'reflection' | 'result' | 'deliverable';
  content: string;
  createdAt: string;
  goalId?: string;
  goalTitle?: string;
}) {
  await initDatabase();
  execAll(
    'INSERT INTO campaign_proofs (id, kind, content, createdAt, goalId, goalTitle) VALUES (?, ?, ?, ?, ?, ?);',
    [proof.id, proof.kind, proof.content, proof.createdAt, proof.goalId ?? null, proof.goalTitle ?? null],
  );
  scheduleSave();
}

export async function removeExecutionProofFromDB(id: string) {
  await initDatabase();
  execAll('DELETE FROM campaign_proofs WHERE id = ?;', [id]);
  scheduleSave();
}

export async function clearCampaignData() {
  await initDatabase();
  execAll('DELETE FROM campaign_quests;');
  execAll('DELETE FROM campaign_proofs;');
  execAll('DELETE FROM settings WHERE key IN (?, ?);', [CAMPAIGN_DIRECTION_KEY, ACTIVE_CAMPAIGN_KEY]);
  scheduleSave();
}

export async function exportDatabase() {
  await initDatabase();
  return db.export();
}

// Check-in helpers
export async function getCheckInFromDB(date: string) {
  await initDatabase();
  const rows = queryRows(
    'SELECT id, date, mood, energy, intention, win, reflection, createdAt, updatedAt FROM check_ins WHERE date = ? LIMIT 1;',
    [date],
  );
  if (rows.length === 0) return null;
  
  const row = rows[0] as any;
  return {
    id: row.id,
    date: row.date,
    mood: row.mood,
    energy: row.energy,
    intention: row.intention,
    win: row.win,
    reflection: row.reflection,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getAllCheckInsFromDB() {
  await initDatabase();
  const rows = queryRows(
    'SELECT id, date, mood, energy, intention, win, reflection, createdAt, updatedAt FROM check_ins ORDER BY date DESC;',
  );
  return rows.map((r: any) => ({
    id: r.id,
    date: r.date,
    mood: r.mood,
    energy: r.energy,
    intention: r.intention,
    win: r.win,
    reflection: r.reflection,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
}

export async function addCheckInToDB(checkIn: {
  id: string;
  date: string;
  mood: string;
  energy: string;
  intention: string;
  win: string;
  reflection: string;
  createdAt: string;
  updatedAt: string;
}) {
  await initDatabase();
  execAll(
    'INSERT OR REPLACE INTO check_ins (id, date, mood, energy, intention, win, reflection, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);',
    [checkIn.id, checkIn.date, checkIn.mood, checkIn.energy, checkIn.intention, checkIn.win, checkIn.reflection, checkIn.createdAt, checkIn.updatedAt],
  );
  scheduleSave();
}

export async function removeCheckInFromDB(date: string) {
  await initDatabase();
  execAll('DELETE FROM check_ins WHERE date = ?;', [date]);
  scheduleSave();
}

export async function clearCheckIns() {
  await initDatabase();
  execAll('DELETE FROM check_ins;');
  scheduleSave();
}

// XP Event helpers
export async function getXPEventsFromDB() {
  await initDatabase();
  const rows = queryRows(
    'SELECT id, date, type, amount, streakLength, description, createdAt, sourceType, sourceId FROM xp_events ORDER BY createdAt DESC;',
  );
  return rows.map((r: any) => ({
    id: r.id,
    date: r.date,
    type: r.type,
    amount: Number(r.amount),
    streakLength: Number(r.streakLength),
    description: r.description,
    createdAt: r.createdAt,
    sourceType: r.sourceType ?? undefined,
    sourceId: r.sourceId ?? undefined,
  }));
}

export async function addXPEventToDB(event: {
  id: string;
  date: string;
  type: string;
  amount: number;
  streakLength: number;
  description: string;
  createdAt: string;
}) {
  await initDatabase();
  execAll(
    'INSERT OR REPLACE INTO xp_events (id, date, type, amount, streakLength, description, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?);',
    [event.id, event.date, event.type, event.amount, event.streakLength, event.description, event.createdAt],
  );
  scheduleSave();
}

export async function addQuestXPEventToDB(event: {
  id: string;
  date: string;
  type: 'daily-quest';
  amount: number;
  description: string;
  createdAt: string;
  sourceType: 'focus' | 'habit';
  sourceId: string;
}) {
  await initDatabase();
  execAll(
    `INSERT OR IGNORE INTO xp_events
      (id, date, type, amount, streakLength, description, createdAt, sourceType, sourceId)
      VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?);`,
    [event.id, event.date, event.type, event.amount, event.description, event.createdAt, event.sourceType, event.sourceId],
  );
  const inserted = db.getRowsModified() > 0;
  scheduleSave();
  return inserted;
}

export async function clearXPEvents() {
  await initDatabase();
  execAll('DELETE FROM xp_events;');
  scheduleSave();
}

// Milestone helpers
export async function getMilestonesFromDB() {
  await initDatabase();
  const rows = queryRows('SELECT id, type, threshold, unlockedAt, description FROM milestones ORDER BY threshold ASC;');
  return rows.map((r: any) => ({
    id: r.id,
    type: r.type,
    threshold: Number(r.threshold),
    unlockedAt: r.unlockedAt ?? null,
    description: r.description,
  }));
}

export async function initializeMilestonesInDB() {
  await initDatabase();
  
  // Initialize check-in streak milestones (10, 20, 30, 40, 50 days)
  const milestones = [10, 20, 30, 40, 50];
  
  for (const threshold of milestones) {
    const existingRows = queryRows('SELECT id FROM milestones WHERE type = ? AND threshold = ?;', ['check-in-streak', threshold]);
    
    if (existingRows.length === 0) {
      const id = `milestone-checkin-${threshold}`;
      const description = `${threshold}-day check-in streak`;
      execAll(
        'INSERT OR REPLACE INTO milestones (id, type, threshold, unlockedAt, description) VALUES (?, ?, ?, ?, ?);',
        [id, 'check-in-streak', threshold, null, description],
      );
    }
  }
  
  scheduleSave();
}

export async function unlockMilestoneInDB(type: string, threshold: number) {
  await initDatabase();
  const now = new Date().toISOString();
  execAll('UPDATE milestones SET unlockedAt = ? WHERE type = ? AND threshold = ?;', [now, type, threshold]);
  scheduleSave();
}

export async function clearMilestones() {
  await initDatabase();
  execAll('DELETE FROM milestones;');
  scheduleSave();
}

export async function importDatabase(buffer: Uint8Array | ArrayBuffer) {
  if (!SQL) {
    SQL = await (initSqlJs as any)({ locateFile: () => sqlWasmUrl });
  }
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const previousDatabase = db;
  const wasInitialized = initialized;

  db = new SQL.Database(bytes);
  try {
    ensureSchema();
    initialized = true;
    await saveImmediate();
  } catch (error) {
    db = previousDatabase;
    initialized = wasInitialized;
    throw error;
  }
}

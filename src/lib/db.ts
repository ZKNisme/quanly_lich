import { neon } from "@neondatabase/serverless";
import type { PlannerState } from "@/types/schedule";

const DEFAULT_WORKSPACE_ID = "default";

function getSqlClient() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("Thiếu biến môi trường DATABASE_URL cho Neon PostgreSQL.");
  }
  return neon(databaseUrl);
}

let schemaPromise: Promise<void> | null = null;
let pushSchemaPromise: Promise<void> | null = null;

export async function ensurePlannerTable(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = getSqlClient();
      await sql`
        CREATE TABLE IF NOT EXISTS planner_workspaces (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

export async function ensurePushTables(): Promise<void> {
  if (!pushSchemaPromise) {
    pushSchemaPromise = (async () => {
      const sql = getSqlClient();
      await sql`
        CREATE TABLE IF NOT EXISTS planner_push_config (
          id TEXT PRIMARY KEY,
          vapid_public_key TEXT NOT NULL,
          vapid_private_key TEXT NOT NULL,
          cron_token TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS planner_push_subscriptions (
          endpoint TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL DEFAULT 'default',
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          user_agent TEXT NOT NULL DEFAULT '',
          device_label TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS planner_notification_logs (
          dedupe_key TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL DEFAULT 'default',
          sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((err) => {
      pushSchemaPromise = null;
      throw err;
    });
  }
  return pushSchemaPromise;
}

export interface StoredPushConfigRow {
  vapidPublicKey: string;
  vapidPrivateKey: string;
  cronToken: string;
}

export async function getStoredPushConfig(
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<StoredPushConfigRow | null> {
  await ensurePushTables();
  const sql = getSqlClient();
  const rows = await sql`
    SELECT vapid_public_key, vapid_private_key, cron_token
    FROM planner_push_config
    WHERE id = ${workspaceId}
    LIMIT 1
  `;
  if (rows.length === 0) return null;
  const row = rows[0] as {
    vapid_public_key: string;
    vapid_private_key: string;
    cron_token: string;
  };
  return {
    vapidPublicKey: row.vapid_public_key,
    vapidPrivateKey: row.vapid_private_key,
    cronToken: row.cron_token,
  };
}

export async function insertPushConfigIfMissing(
  config: StoredPushConfigRow,
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<StoredPushConfigRow> {
  await ensurePushTables();
  const sql = getSqlClient();
  await sql`
    INSERT INTO planner_push_config (id, vapid_public_key, vapid_private_key, cron_token)
    VALUES (${workspaceId}, ${config.vapidPublicKey}, ${config.vapidPrivateKey}, ${config.cronToken})
    ON CONFLICT (id) DO NOTHING
  `;
  const existing = await getStoredPushConfig(workspaceId);
  return existing ?? config;
}

export interface StoredPushSubscription {
  endpoint: string;
  workspaceId: string;
  p256dh: string;
  auth: string;
  userAgent: string;
  deviceLabel: string;
  updatedAt: string;
}

export async function upsertPushSubscription(params: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
  deviceLabel?: string;
  workspaceId?: string;
}): Promise<void> {
  await ensurePushTables();
  const sql = getSqlClient();
  const workspaceId = params.workspaceId ?? DEFAULT_WORKSPACE_ID;
  const userAgent = (params.userAgent ?? "").slice(0, 300);
  const deviceLabel = (params.deviceLabel ?? "").slice(0, 100);

  await sql`
    INSERT INTO planner_push_subscriptions (
      endpoint, workspace_id, p256dh, auth, user_agent, device_label, updated_at
    )
    VALUES (
      ${params.endpoint}, ${workspaceId}, ${params.p256dh}, ${params.auth},
      ${userAgent}, ${deviceLabel}, NOW()
    )
    ON CONFLICT (endpoint)
    DO UPDATE SET
      workspace_id = EXCLUDED.workspace_id,
      p256dh = EXCLUDED.p256dh,
      auth = EXCLUDED.auth,
      user_agent = EXCLUDED.user_agent,
      device_label = EXCLUDED.device_label,
      updated_at = NOW()
  `;
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  await ensurePushTables();
  const sql = getSqlClient();
  await sql`
    DELETE FROM planner_push_subscriptions
    WHERE endpoint = ${endpoint}
  `;
}

export async function listPushSubscriptions(
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<StoredPushSubscription[]> {
  await ensurePushTables();
  const sql = getSqlClient();
  const rows = await sql`
    SELECT endpoint, workspace_id, p256dh, auth, user_agent, device_label, updated_at
    FROM planner_push_subscriptions
    WHERE workspace_id = ${workspaceId}
    ORDER BY updated_at DESC
  `;
  return (
    rows as Array<{
      endpoint: string;
      workspace_id: string;
      p256dh: string;
      auth: string;
      user_agent: string;
      device_label: string;
      updated_at: string | Date;
    }>
  ).map((r) => ({
    endpoint: r.endpoint,
    workspaceId: r.workspace_id,
    p256dh: r.p256dh,
    auth: r.auth,
    userAgent: r.user_agent,
    deviceLabel: r.device_label,
    updatedAt:
      r.updated_at instanceof Date
        ? r.updated_at.toISOString()
        : String(r.updated_at),
  }));
}

export async function hasNotificationBeenSent(
  dedupeKey: string
): Promise<boolean> {
  await ensurePushTables();
  const sql = getSqlClient();
  const rows = await sql`
    SELECT 1 FROM planner_notification_logs
    WHERE dedupe_key = ${dedupeKey}
    LIMIT 1
  `;
  return rows.length > 0;
}

export async function markNotificationSent(
  dedupeKey: string,
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<void> {
  await ensurePushTables();
  const sql = getSqlClient();
  await sql`
    INSERT INTO planner_notification_logs (dedupe_key, workspace_id, sent_at)
    VALUES (${dedupeKey}, ${workspaceId}, NOW())
    ON CONFLICT (dedupe_key) DO NOTHING
  `;
}

export async function pruneOldNotificationLogs(): Promise<void> {
  await ensurePushTables();
  const sql = getSqlClient();
  await sql`
    DELETE FROM planner_notification_logs
    WHERE sent_at < NOW() - INTERVAL '14 days'
  `;
}

export async function getWorkspaceFromDb(
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<{ exists: boolean; data: unknown; updatedAt: string | null }> {
  await ensurePlannerTable();
  const sql = getSqlClient();
  const rows = await sql`
    SELECT data, updated_at
    FROM planner_workspaces
    WHERE id = ${workspaceId}
    LIMIT 1
  `;

  if (rows.length === 0) {
    return { exists: false, data: null, updatedAt: null };
  }

  const row = rows[0] as { data: unknown; updated_at: string | Date };
  return {
    exists: true,
    data: row.data,
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at),
  };
}

export async function saveWorkspaceToDb(
  state: PlannerState,
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<{ updatedAt: string }> {
  await ensurePlannerTable();
  const sql = getSqlClient();
  const jsonPayload = JSON.stringify(state);

  const rows = await sql`
    INSERT INTO planner_workspaces (id, data, updated_at)
    VALUES (${workspaceId}, ${jsonPayload}::jsonb, NOW())
    ON CONFLICT (id)
    DO UPDATE SET
      data = EXCLUDED.data,
      updated_at = NOW()
    RETURNING updated_at
  `;

  const row = rows[0] as { updated_at: string | Date } | undefined;
  return {
    updatedAt:
      row?.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row?.updated_at ?? new Date().toISOString()),
  };
}


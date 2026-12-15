import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { users, validationReports } from './schema.ts';

export type SubscriptionTier = 'free' | 'pro';
export type SubscriptionPlan = 'monthly' | 'annual' | null;

export const FREE_REPORT_LIMIT = 1;

let _ensuredFreeColumn = false;
let _ensurePromise: Promise<void> | null = null;

/**
 * Idempotently guarantees the `free_reports_used` column exists on `users`
 * (keeps both Cloud SQL and external Neon/Render Postgres environments synced).
 */
export async function ensureUsersQuotaSchema(): Promise<void> {
  if (_ensuredFreeColumn) return;
  if (_ensurePromise) return _ensurePromise;
  _ensurePromise = db
    .execute(
      sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS free_reports_used integer NOT NULL DEFAULT 0`
    )
    .then(() => {
      _ensuredFreeColumn = true;
    })
    .catch((err) => {
      _ensurePromise = null;
      throw err;
    });
  return _ensurePromise;
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
}) {
  try {
    await ensureUsersQuotaSchema();
    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName ?? null,
        photoUrl: params.photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          displayName: params.displayName ?? null,
          photoUrl: params.photoUrl ?? null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    await ensureUsersQuotaSchema();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getUserByUid:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function getEffectiveFreeReportsUsed(
  uid: string,
  storedFreeUsed = 0
): Promise<number> {
  try {
    await ensureUsersQuotaSchema();
    const countRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(validationReports)
      .where(eq(validationReports.userUid, uid));
    const reportCount = Number(countRows[0]?.count ?? 0);
    return Math.max(Number(storedFreeUsed) || 0, reportCount);
  } catch (error) {
    console.error('Database query failed in getEffectiveFreeReportsUsed:', error);
    return Math.max(Number(storedFreeUsed) || 0, 0);
  }
}

/**
 * Atomically claims the 1 free analysis allowance for a Free-tier user.
 * Prevents concurrent duplicate requests or report deletion from bypassing the 1-report limit.
 * Returns true if the free slot was claimed, false if the allowance was already exhausted.
 */
export async function claimFreeReportSlot(uid: string): Promise<boolean> {
  try {
    await ensureUsersQuotaSchema();
    const result = await db.execute(sql`
      UPDATE users
      SET free_reports_used = GREATEST(
        free_reports_used,
        (SELECT COUNT(*)::int FROM validation_reports WHERE user_uid = ${uid})
      ) + 1
      WHERE uid = ${uid}
        AND subscription_tier = 'free'
        AND GREATEST(
          free_reports_used,
          (SELECT COUNT(*)::int FROM validation_reports WHERE user_uid = ${uid})
        ) < ${FREE_REPORT_LIMIT}
      RETURNING free_reports_used
    `);
    return (result.rows?.length ?? 0) > 0;
  } catch (error) {
    console.error('Database query failed in claimFreeReportSlot:', error);
    throw new Error('Failed to verify free analysis allowance.', {
      cause: error,
    });
  }
}

/**
 * Refunds a claimed free slot if the validation pipeline errors before saving a report.
 */
export async function refundFreeReportSlot(uid: string): Promise<void> {
  try {
    await ensureUsersQuotaSchema();
    await db.execute(sql`
      UPDATE users
      SET free_reports_used = GREATEST(0, free_reports_used - 1)
      WHERE uid = ${uid} AND subscription_tier = 'free'
    `);
  } catch (error) {
    console.error('Database query failed in refundFreeReportSlot:', error);
  }
}

export async function updateUserSubscription(
  uid: string,
  tier: SubscriptionTier,
  plan: SubscriptionPlan
) {
  try {
    await ensureUsersQuotaSchema();
    const result = await db
      .update(users)
      .set({
        subscriptionTier: tier,
        subscriptionPlan: tier === 'pro' ? plan ?? 'monthly' : null,
        subscriptionUpdatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();

    return result[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateUserSubscription:', error);
    throw new Error('Failed to update subscription status.', { cause: error });
  }
}

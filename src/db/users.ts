import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export type SubscriptionTier = 'free' | 'pro';
export type SubscriptionPlan = 'monthly' | 'annual' | null;

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
}) {
  try {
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

export async function updateUserSubscription(
  uid: string,
  tier: SubscriptionTier,
  plan: SubscriptionPlan
) {
  try {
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

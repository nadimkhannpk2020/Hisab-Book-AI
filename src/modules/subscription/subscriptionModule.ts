export type PlanTier = 'free' | 'family_pro' | 'business';

export type FeatureEntitlementKey =
  | 'unlimited_transactions'
  | 'ai_voice_assistant'
  | 'ai_bill_scanner'
  | 'ai_financial_advisor'
  | 'multi_format_exports'
  | 'family_accounts'
  | 'cloud_sync_supabase';

export interface SubscriptionPlanInfo {
  tier: PlanTier;
  status: 'active' | 'trialing' | 'past_due' | 'canceled';
  label: string;
  maxFamilyMembers: number;
  cloudSyncEnabled: boolean;
  entitlements: Record<FeatureEntitlementKey, boolean>;
}

const PLAN_DEFINITIONS: Record<PlanTier, SubscriptionPlanInfo> = {
  free: {
    tier: 'free',
    status: 'active',
    label: 'Personal Local Workspace',
    maxFamilyMembers: 10,
    cloudSyncEnabled: false,
    entitlements: {
      unlimited_transactions: true,
      ai_voice_assistant: true,
      ai_bill_scanner: true,
      ai_financial_advisor: true,
      multi_format_exports: true,
      family_accounts: true,
      cloud_sync_supabase: false,
    },
  },
  family_pro: {
    tier: 'family_pro',
    status: 'active',
    label: 'Family Cloud Pro',
    maxFamilyMembers: 10,
    cloudSyncEnabled: true,
    entitlements: {
      unlimited_transactions: true,
      ai_voice_assistant: true,
      ai_bill_scanner: true,
      ai_financial_advisor: true,
      multi_format_exports: true,
      family_accounts: true,
      cloud_sync_supabase: true,
    },
  },
  business: {
    tier: 'business',
    status: 'active',
    label: 'Household & Business Plus',
    maxFamilyMembers: 25,
    cloudSyncEnabled: true,
    entitlements: {
      unlimited_transactions: true,
      ai_voice_assistant: true,
      ai_bill_scanner: true,
      ai_financial_advisor: true,
      multi_format_exports: true,
      family_accounts: true,
      cloud_sync_supabase: true,
    },
  },
};

/**
 * Subscription & Entitlements module ready for future billing providers
 * (Razorpay / Stripe / Supabase billing webhooks). All core local features
 * remain unlocked without paywalls on the default workspace plan.
 */
export class SubscriptionModuleService {
  private currentTier: PlanTier = 'free';

  getCurrentPlan(): SubscriptionPlanInfo {
    return PLAN_DEFINITIONS[this.currentTier];
  }

  setPlanTier(tier: PlanTier): SubscriptionPlanInfo {
    this.currentTier = tier;
    return this.getCurrentPlan();
  }

  hasEntitlement(feature: FeatureEntitlementKey): boolean {
    return Boolean(PLAN_DEFINITIONS[this.currentTier].entitlements[feature]);
  }
}

export const subscriptionModule = new SubscriptionModuleService();

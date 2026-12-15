// Browser-neutral keys shared by the hub's early redirect and account-aware welcome policy.
const preferenceKey = 'dynamic-learner.ui.landing.v1';
export const landingGuestKey = preferenceKey + '.guest';
export const landingAccountPrefix = preferenceKey + '.account.';

export function landingMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

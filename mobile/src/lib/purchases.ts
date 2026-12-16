import { Linking, Platform } from "react-native";
import Purchases, { PACKAGE_TYPE, type PurchasesPackage } from "react-native-purchases";
import { env } from "./env";

/**
 * Hunter Pro purchases through Apple and Google, via RevenueCat.
 * Switched off (Pro sheet shows "coming soon") until the RevenueCat keys are in the build.
 * The store tells our server through the RevenueCat webhook; the app then re-reads my_pro().
 */
const apiKey = () => (Platform.OS === "ios" ? env.revenueCatIos : Platform.OS === "android" ? env.revenueCatAndroid : "");

export const purchasesReady = () => Boolean(apiKey());

let configuredFor: string | null = null;

/** Sets RevenueCat up for this player. Their PadelHunt user id is the RevenueCat app user id. */
export async function startPurchases(userId: string) {
  if (!purchasesReady() || configuredFor === userId) return;
  if (configuredFor === null) Purchases.configure({ apiKey: apiKey(), appUserID: userId });
  else await Purchases.logIn(userId);
  configuredFor = userId;
}

export type ProPlans = { monthly: PurchasesPackage | null; annual: PurchasesPackage | null };

export async function getPlans(userId: string): Promise<ProPlans> {
  if (!purchasesReady()) return { monthly: null, annual: null };
  await startPurchases(userId);
  const offerings = await Purchases.getOfferings();
  const pkgs = offerings.current?.availablePackages ?? [];
  return {
    monthly: pkgs.find((p) => p.packageType === PACKAGE_TYPE.MONTHLY) ?? null,
    annual: pkgs.find((p) => p.packageType === PACKAGE_TYPE.ANNUAL) ?? null,
  };
}

export type BuyResult = "bought" | "cancelled";

/** Buys a plan. A creator or partner code rides along so they get credit for the sign-up. */
export async function buyPlan(userId: string, pkg: PurchasesPackage, referral?: string): Promise<BuyResult> {
  await startPurchases(userId);
  const code = referral?.trim().toUpperCase();
  if (code) await Purchases.setAttributes({ referral_code: code });
  try {
    await Purchases.purchasePackage(pkg);
    return "bought";
  } catch (e) {
    if ((e as { userCancelled?: boolean | null }).userCancelled) return "cancelled";
    throw new Error("The purchase didn't go through. You haven't been charged.");
  }
}

export async function restorePlans(userId: string) {
  await startPurchases(userId);
  await Purchases.restorePurchases();
}

/** Apple offer codes (e.g. the Everything Padel first-year deal) are typed into Apple's own sheet. */
export const canRedeemCode = () => Platform.OS === "ios" && purchasesReady();
export async function redeemCode(userId: string) {
  await startPurchases(userId);
  await Purchases.presentCodeRedemptionSheet();
}

/** The store's own page for cancelling or changing the plan. */
export async function manageSubscription() {
  if (purchasesReady()) {
    try {
      await Purchases.showManageSubscriptions();
      return;
    } catch {
      // fall through to the store page
    }
  }
  const url = Platform.OS === "ios" ? "https://apps.apple.com/account/subscriptions" : "https://play.google.com/store/account/subscriptions";
  await Linking.openURL(url).catch(() => {});
}

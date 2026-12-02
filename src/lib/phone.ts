import { createHmac } from "node:crypto";

/**
 * UK mobiles only for now: 07xxx, +447xxx or 447xxx become +447xxxxxxxxx.
 * Returns null for anything else (landlines can't receive the code reliably).
 */
export function normaliseUkMobile(raw: string): string | null {
  const digits = raw.replace(/[\s().-]/g, "");
  const m = digits.match(/^(?:\+?44|0)(7\d{9})$/);
  return m ? `+44${m[1]}` : null;
}

/** Keyed hash so the database can spot reused numbers without storing them. */
export function hashPhone(e164: string, secret: string): string {
  return createHmac("sha256", secret).update(e164).digest("hex");
}

type TwilioConfig = { accountSid: string; authToken: string; serviceSid: string; hashSecret: string };

export function twilioConfig(env: Record<string, string | undefined> = process.env): TwilioConfig | null {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SID, PHONE_HASH_SECRET } = env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SID || !PHONE_HASH_SECRET) return null;
  return { accountSid: TWILIO_ACCOUNT_SID, authToken: TWILIO_AUTH_TOKEN, serviceSid: TWILIO_VERIFY_SID, hashSecret: PHONE_HASH_SECRET };
}

async function verifyCall(cfg: TwilioConfig, path: string, body: Record<string, string>) {
  const res = await fetch(`https://verify.twilio.com/v2/Services/${cfg.serviceSid}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { status?: string };
  return { ok: res.ok, status: json.status ?? null, httpStatus: res.status };
}

/** Texts a 6-digit code. Twilio handles retries, expiry and rate limits. */
export function sendCode(cfg: TwilioConfig, e164: string) {
  return verifyCall(cfg, "Verifications", { To: e164, Channel: "sms" });
}

/** True when the code matches. */
export async function checkCode(cfg: TwilioConfig, e164: string, code: string) {
  const r = await verifyCall(cfg, "VerificationCheck", { To: e164, Code: code });
  return r.ok && r.status === "approved";
}

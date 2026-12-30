import crypto from 'node:crypto';
import type { CfEnv } from './cf.js';

export type RazorpayAccount = 'default' | 'skillbridge';

function readEnv(env: CfEnv | undefined, key: string): string {
  const fromCf = env?.[key];
  if (typeof fromCf === 'string' && fromCf.trim()) return fromCf.trim();
  if (typeof process !== 'undefined' && process.env?.[key]) {
    return String(process.env[key]).trim();
  }
  return '';
}

export function getRazorpayCredentials(
  env?: CfEnv,
  account: RazorpayAccount = 'default'
): {
  keyId: string;
  keySecret: string;
} {
  if (account === 'skillbridge') {
    const sbKeyId =
      readEnv(env, 'SKILLBRIDGE_RAZORPAY_KEY_ID') ||
      readEnv(env, 'VITE_SKILLBRIDGE_RAZORPAY_KEY_ID');
    const sbKeySecret = readEnv(env, 'SKILLBRIDGE_RAZORPAY_KEY_SECRET');
    if (!sbKeyId || !sbKeySecret) {
      throw new Error(
        'SKILLBRIDGE_RAZORPAY_KEY_ID or SKILLBRIDGE_RAZORPAY_KEY_SECRET is missing.'
      );
    }
    return { keyId: sbKeyId, keySecret: sbKeySecret };
  }

  const keyId = readEnv(env, 'RAZORPAY_KEY_ID') || readEnv(env, 'VITE_RAZORPAY_KEY_ID');
  const keySecret = readEnv(env, 'RAZORPAY_KEY_SECRET');

  if (!keyId || !keySecret) {
    throw new Error('RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing.');
  }

  return { keyId, keySecret };
}

interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  notes?: Record<string, string>;
}

interface RazorpayPaymentResponse {
  id: string;
  order_id?: string;
  amount?: number;
  email?: string;
  contact?: string | number;
  notes?: Record<string, string>;
}

async function razorpayRequest<T>(
  env: CfEnv | undefined,
  account: RazorpayAccount,
  path: string,
  options: { method: 'GET' | 'POST'; body?: unknown }
): Promise<T> {
  const { keyId, keySecret } = getRazorpayCredentials(env, account);
  const auth = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');

  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: options.method,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let json: unknown = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = {};
  }

  if (!res.ok) {
    const errObj = json as { error?: { description?: string; code?: string } };
    throw new Error(
      errObj?.error?.description ||
        `Razorpay API error (${res.status}): ${text || res.statusText}`
    );
  }

  return json as T;
}

export function getRazorpayClient(
  env?: CfEnv,
  account: RazorpayAccount = 'default'
) {
  return {
    orders: {
      create(payload: {
        amount: number;
        currency: string;
        receipt: string;
        notes: Record<string, string>;
      }): Promise<RazorpayOrderResponse> {
        return razorpayRequest<RazorpayOrderResponse>(env, account, '/orders', {
          method: 'POST',
          body: payload,
        });
      },
      fetch(orderId: string): Promise<RazorpayOrderResponse> {
        return razorpayRequest<RazorpayOrderResponse>(
          env,
          account,
          `/orders/${encodeURIComponent(orderId)}`,
          { method: 'GET' }
        );
      },
    },
    payments: {
      fetch(paymentId: string): Promise<RazorpayPaymentResponse> {
        return razorpayRequest<RazorpayPaymentResponse>(
          env,
          account,
          `/payments/${encodeURIComponent(paymentId)}`,
          { method: 'GET' }
        );
      },
    },
  };
}

export function verifyRazorpayCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  env?: CfEnv,
  account: RazorpayAccount = 'default'
): boolean {
  let keySecret: string;
  try {
    keySecret = getRazorpayCredentials(env, account).keySecret;
  } catch {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== signatureBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

function verifyHmacSha256(rawBody: string, signature: string, secret: string): boolean {
  if (!secret || !signature) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== signatureBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  env?: CfEnv
): boolean {
  return verifyRazorpayWebhookAccount(rawBody, signature, env) !== null;
}

export function verifyRazorpayWebhookAccount(
  rawBody: string,
  signature: string,
  env?: CfEnv
): RazorpayAccount | null {
  const defaultSecret = readEnv(env, 'RAZORPAY_WEBHOOK_SECRET');
  if (verifyHmacSha256(rawBody, signature, defaultSecret)) {
    return 'default';
  }

  const skillbridgeSecret = readEnv(env, 'SKILLBRIDGE_RAZORPAY_WEBHOOK_SECRET');
  if (verifyHmacSha256(rawBody, signature, skillbridgeSecret)) {
    return 'skillbridge';
  }

  return null;
}

export function formatISTDateTime(date = new Date()): string {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

function isValidPromoCode(
  code: string | undefined,
  envValue: string | undefined,
  defaultCode: string
): boolean {
  const normalized = (code || '').trim().toUpperCase();
  if (!normalized) return false;

  const allowedCodes = (envValue || defaultCode)
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);

  return allowedCodes.includes(normalized);
}

export function isValidSkillBridgeCode(
  code: string | undefined,
  env?: CfEnv
): boolean {
  return isValidPromoCode(
    code,
    readEnv(env, 'SKILLBRIDGE_PROMO_CODES') || undefined,
    'SB50'
  );
}

export function isValidWingCode(
  code: string | undefined,
  env?: CfEnv
): boolean {
  return isValidPromoCode(
    code,
    readEnv(env, 'WING_PROMO_CODES') || undefined,
    'WM25'
  );
}

export function getPrimarySkillBridgeCode(env?: CfEnv): string {
  const raw = readEnv(env, 'SKILLBRIDGE_PROMO_CODES') || 'SB50';
  return raw.split(',')[0]?.trim().toUpperCase() || 'SB50';
}

export function buildInvoiceNumber(
  paymentId: string,
  prefix = 'VW',
  suffixLength = prefix === 'SB' ? 3 : 6
): string {
  const now = new Date();
  const ym = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .replace('-', '');
  const suffix = paymentId.replace(/^pay_/, '').slice(-suffixLength).toUpperCase();
  return `${prefix}-${ym}-${suffix}`;
}

export interface CfEnv {
  ASSETS?: {
    fetch: (input: Request | URL | string, init?: RequestInit) => Promise<Response>;
  };
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  SKILLBRIDGE_RAZORPAY_KEY_ID?: string;
  SKILLBRIDGE_RAZORPAY_KEY_SECRET?: string;
  SKILLBRIDGE_PROMO_CODES?: string;
  WING_PROMO_CODES?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  TEAM_NOTIFICATION_EMAIL?: string;
  SKILLBRIDGE_NOTIFICATION_EMAIL?: string;
  GST_LOOKUP_API_KEY?: string;
  GSTIN_API_KEY?: string;
  GST_API_KEY?: string;
  VITE_GST_LOOKUP_API_KEY?: string;
  GST_LOOKUP_API_URL?: string;
  GOOGLE_PLACES_API_KEY?: string;
  GOOGLE_PLACE_ID?: string;
  GOOGLE_SHEETS_URL?: string;
  VITE_GOOGLE_SHEETS_URL?: string;
  [key: string]: unknown;
}

export interface CfEventContext {
  request: Request;
  env: CfEnv;
  params: Record<string, string | string[]>;
  waitUntil: (promise: Promise<unknown>) => void;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
}

export type CfPagesFunction = (
  context: CfEventContext
) => Response | Promise<Response>;

export type AssetLoader = (assetPath: string) => Promise<Uint8Array | null>;

/**
 * Copies string bindings from Cloudflare `context.env` into `process.env`
 * so shared Node-compatible helpers can read secrets consistently.
 */
export function syncProcessEnv(env: CfEnv): void {
  if (typeof process === 'undefined' || !process.env) return;
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string') {
      process.env[key] = value;
    }
  }
}

export function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

export async function readJsonBody<T>(request: Request): Promise<T> {
  try {
    const text = await request.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

export function createAssetLoader(context: CfEventContext): AssetLoader {
  return async (assetPath: string): Promise<Uint8Array | null> => {
    if (!context.env.ASSETS) return null;
    try {
      const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
      const assetUrl = new URL(normalized, context.request.url);
      const res = await context.env.ASSETS.fetch(assetUrl);
      if (!res.ok) return null;
      return new Uint8Array(await res.arrayBuffer());
    } catch {
      return null;
    }
  };
}

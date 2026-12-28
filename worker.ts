import type { CfEnv, CfEventContext, CfPagesFunction } from './functions/api/_lib/cf.js';
import { jsonResponse } from './functions/api/_lib/cf.js';
import { onRequest as createOrder } from './functions/api/create-order.js';
import { onRequest as googleReviews } from './functions/api/google-reviews.js';
import { onRequest as gstLookup } from './functions/api/gst-lookup.js';
import { onRequest as razorpayWebhook } from './functions/api/razorpay-webhook.js';
import { onRequest as sendEnquiryEmails } from './functions/api/send-enquiry-emails.js';
import { onRequest as verifyPayment } from './functions/api/verify-payment.js';
import { onRequest as verifySkillbridge } from './functions/api/verify-skillbridge.js';

const API_ROUTES: Record<string, CfPagesFunction> = {
  '/api/create-order': createOrder,
  '/api/google-reviews': googleReviews,
  '/api/gst-lookup': gstLookup,
  '/api/razorpay-webhook': razorpayWebhook,
  '/api/send-enquiry-emails': sendEnquiryEmails,
  '/api/verify-payment': verifyPayment,
  '/api/verify-skillbridge': verifySkillbridge,
};

export default {
  async fetch(
    request: Request,
    env: CfEnv,
    ctx: { waitUntil: (promise: Promise<unknown>) => void }
  ): Promise<Response> {
    const url = new URL(request.url);
    const handler = API_ROUTES[url.pathname];

    if (handler) {
      const context: CfEventContext = {
        request,
        env,
        params: {},
        waitUntil: (p) => ctx.waitUntil(p),
        next: () =>
          env.ASSETS
            ? env.ASSETS.fetch(request)
            : Promise.resolve(new Response('Not found', { status: 404 })),
      };
      return handler(context);
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'API route not found' }, 404);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};

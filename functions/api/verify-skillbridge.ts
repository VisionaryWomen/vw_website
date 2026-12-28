import {
  CfPagesFunction,
  jsonResponse,
  readJsonBody,
  syncProcessEnv,
} from './_lib/cf.js';
import { isValidSkillBridgeCode, isValidWingCode } from './_lib/razorpay.js';

export const onRequest: CfPagesFunction = async (context) => {
  if (context.request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  syncProcessEnv(context.env);

  const body = await readJsonBody<{ code?: string; offerType?: string }>(
    context.request
  );
  const code = String(body.code || '').trim();
  const offerType = String(body.offerType || 'skillbridge').trim().toLowerCase();

  if (!code) {
    return jsonResponse(
      {
        valid: false,
        error:
          offerType === 'wing'
            ? 'Please enter your Wing Member promo code.'
            : 'Please enter your SkillBridge promo code.',
      },
      400
    );
  }

  if (offerType === 'wing') {
    if (!isValidWingCode(code, context.env)) {
      return jsonResponse(
        {
          valid: false,
          error:
            'Invalid Wing Member code. Please check your code or choose Standard Enrollment.',
        },
        400
      );
    }
    return jsonResponse({
      valid: true,
      message: 'Wing Member verified! 25% OFF applied.',
    });
  }

  if (!isValidSkillBridgeCode(code, context.env)) {
    return jsonResponse(
      {
        valid: false,
        error:
          'Invalid SkillBridge code. Please check your code or choose Standard Enrollment.',
      },
      400
    );
  }

  return jsonResponse({
    valid: true,
    message: 'SkillBridge membership verified! 50% OFF applied.',
  });
};

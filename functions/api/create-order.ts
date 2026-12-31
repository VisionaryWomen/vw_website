import {
  CfPagesFunction,
  jsonResponse,
  readJsonBody,
  syncProcessEnv,
} from './_lib/cf.js';
import {
  getRazorpayClient,
  getRazorpayCredentials,
  isValidSkillBridgeCode,
  isValidWingCode,
  RazorpayAccount,
} from './_lib/razorpay.js';

const SKILLBRIDGE_MEMBERSHIP_INR = 2360; // INR 2,000 + 18% GST (INR 360)

interface CartOrderItem {
  courseId?: string;
  title?: string;
  subtitle?: string;
  originalInr?: number;
  amountInr?: number;
}

interface CreateOrderBody {
  paymentType?: 'course' | 'skillbridge';
  courseId?: string;
  courseTitle?: string;
  tierId?: string;
  tierLabel?: string;
  skillbridgeCode?: string;
  promoCode?: string;
  amountInr?: number;
  cartItems?: CartOrderItem[];
  studentName?: string;
  studentEmail?: string;
  studentPhone?: string;
  studentAddress?: string;
  pinCode?: string;
  cityState?: string;
  country?: string;
  gstin?: string;
  qualification?: string;
  organization?: string;
}

export const onRequest: CfPagesFunction = async (context) => {
  if (context.request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  syncProcessEnv(context.env);

  try {
    const body = await readJsonBody<CreateOrderBody>(context.request);
    const isSkillBridgeMembership =
      body.paymentType === 'skillbridge' || body.courseId === 'skillbridge-membership';
    const account: RazorpayAccount = isSkillBridgeMembership ? 'skillbridge' : 'default';

    const studentName = (body.studentName || '').trim();
    const studentEmail = (body.studentEmail || '').trim();
    const studentPhone = (body.studentPhone || '').trim();
    const studentAddress = (body.studentAddress || '').trim();
    const pinCode = (body.pinCode || '').trim();
    const cityState = (body.cityState || '').trim();
    const country = (body.country || '').trim();
    const gstin = (body.gstin || '').trim().toUpperCase();
    const courseTitle = isSkillBridgeMembership
      ? 'SkillBridge Membership (Valid till March 2027)'
      : (body.courseTitle || '').trim();
    const courseId = isSkillBridgeMembership
      ? 'skillbridge-membership'
      : (body.courseId || 'course').trim();
    const tierId = (body.tierId || '').trim().toLowerCase();
    const tierLabel = isSkillBridgeMembership
      ? 'Annual Membership · Incl. 18% GST'
      : (body.tierLabel || 'Standard').trim();
    const promoCode = (body.promoCode || body.skillbridgeCode || '').trim();
    const qualification = (body.qualification || '').trim();
    const organization = (body.organization || '').trim();
    const amountInr = isSkillBridgeMembership
      ? SKILLBRIDGE_MEMBERSHIP_INR
      : Number(body.amountInr);

    if (!isSkillBridgeMembership) {
      if (
        (tierId === 'skillbridge' || tierLabel.toLowerCase().includes('skillbridge')) &&
        !isValidSkillBridgeCode(promoCode, context.env)
      ) {
        return jsonResponse(
          { error: 'Valid SkillBridge promo code is required for the 50% OFF fee.' },
          403
        );
      }

      if (
        (tierId === 'wing' || tierLabel.toLowerCase().includes('wing')) &&
        !isValidWingCode(promoCode, context.env)
      ) {
        return jsonResponse(
          { error: 'Valid Wing Member promo code is required for the 25% OFF fee.' },
          403
        );
      }
    }

    if (!studentName || !studentEmail || !studentPhone || !courseTitle) {
      return jsonResponse(
        { error: 'Name, email, phone, and program are required.' },
        400
      );
    }

    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      return jsonResponse({ error: 'Invalid payment amount.' }, 400);
    }

    const razorpay = getRazorpayClient(context.env, account);
    const { keyId } = getRazorpayCredentials(context.env, account);
    const amountPaise = Math.round(amountInr * 100);
    const receipt = `${isSkillBridgeMembership ? 'sb' : 'vw'}_${Date.now()}`.slice(0, 40);

    const cleanNote = (val: string, maxLen: number) =>
      val
        .replace(/[\u2013\u2014\u00B7]/g, '-')
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);

    const sanitizedCartItems = Array.isArray(body.cartItems)
      ? body.cartItems
          .map((item) => ({
            t: cleanNote(String(item.title || ''), 48),
            a: Number(item.amountInr || 0),
            ...(item.originalInr && Number(item.originalInr) > Number(item.amountInr || 0)
              ? { o: Number(item.originalInr) }
              : {}),
          }))
          .filter((item) => item.t && Number.isFinite(item.a) && item.a > 0)
      : [];

    if (!isSkillBridgeMembership && sanitizedCartItems.length > 0) {
      const cartSum = sanitizedCartItems.reduce((sum, item) => sum + item.a, 0);
      if (Math.abs(cartSum - amountInr) > 1) {
        return jsonResponse(
          { error: 'Cart items total does not match payment amount.' },
          400
        );
      }
    }

    let cartItemsNote = '';
    if (sanitizedCartItems.length > 0) {
      const encoded = JSON.stringify(sanitizedCartItems);
      if (encoded.length <= 250) {
        cartItemsNote = encoded;
      } else {
        const compact = JSON.stringify(
          sanitizedCartItems.map((i) => ({ t: i.t.slice(0, 26), a: i.a }))
        );
        if (compact.length <= 250) {
          cartItemsNote = compact;
        }
      }
    }

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        paymentType: isSkillBridgeMembership ? 'skillbridge' : 'course',
        courseId: cleanNote(courseId, 120),
        courseTitle: cleanNote(courseTitle, 200),
        tierLabel: cleanNote(tierLabel, 100),
        ...(cartItemsNote ? { cartItems: cartItemsNote } : {}),
        studentName: cleanNote(studentName, 150),
        studentEmail: cleanNote(studentEmail, 150),
        studentPhone: cleanNote(studentPhone, 40),
        studentAddress: cleanNote(studentAddress, 200),
        pinCode: cleanNote(pinCode, 20),
        cityState: cleanNote(cityState, 120),
        country: cleanNote(country, 80),
        gstin: cleanNote(gstin, 20),
        qualification: cleanNote(qualification, 120),
        organization: cleanNote(organization, 120),
      },
    });

    return jsonResponse({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
    });
  } catch (err: unknown) {
    const rzpErr = err as { error?: { description?: string; code?: string }; message?: string };
    const message =
      rzpErr?.error?.description ||
      rzpErr?.message ||
      (err instanceof Error ? err.message : 'Unable to create Razorpay order.');
    console.error('create-order error:', JSON.stringify(err));
    return jsonResponse({ error: message }, 500);
  }
};

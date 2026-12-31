import {
  CfPagesFunction,
  createAssetLoader,
  jsonResponse,
  readJsonBody,
  syncProcessEnv,
} from './_lib/cf.js';
import {
  buildInvoiceNumber,
  formatISTDateTime,
  getPrimarySkillBridgeCode,
  getRazorpayClient,
  RazorpayAccount,
  verifyRazorpayCheckoutSignature,
} from './_lib/razorpay.js';
import {
  sendPaymentInvoiceEmails,
  sendSkillBridgeInvoiceEmails,
} from './_lib/mailer.js';
import type { InvoiceLineItem } from './_lib/invoice.js';

function parseCartItems(
  bodyItems: unknown,
  notesCartItems?: string
): InvoiceLineItem[] | undefined {
  if (Array.isArray(bodyItems) && bodyItems.length > 0) {
    const valid = bodyItems
      .map((item: Record<string, unknown>) => ({
        title: String(item?.title || '').trim(),
        subtitle: item?.subtitle ? String(item.subtitle).trim() : undefined,
        qty: 1,
        originalInr: Number(item?.originalInr || 0) || undefined,
        amountInr: Number(item?.amountInr || 0),
      }))
      .filter((item) => item.title && Number.isFinite(item.amountInr) && item.amountInr > 0);
    if (valid.length > 0) return valid;
  }

  if (notesCartItems) {
    try {
      const parsed = JSON.parse(notesCartItems);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed
          .map((item: Record<string, unknown>) => ({
            title: String(item?.t || item?.title || '').trim(),
            qty: 1,
            originalInr: Number(item?.o || item?.originalInr || 0) || undefined,
            amountInr: Number(item?.a || item?.amountInr || 0),
          }))
          .filter((item) => item.title && Number.isFinite(item.amountInr) && item.amountInr > 0);
        if (valid.length > 0) return valid;
      }
    } catch {
      // Ignore malformed notes JSON
    }
  }

  return undefined;
}

interface VerifyPaymentBody {
  paymentType?: 'course' | 'skillbridge';
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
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
  courseTitle?: string;
  tierLabel?: string;
  cartItems?: InvoiceLineItem[];
}

export const onRequest: CfPagesFunction = async (context) => {
  if (context.request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  syncProcessEnv(context.env);
  const assetLoader = createAssetLoader(context);

  try {
    const body = await readJsonBody<VerifyPaymentBody>(context.request);
    const isSkillBridgeMembership = body.paymentType === 'skillbridge';
    const account: RazorpayAccount = isSkillBridgeMembership ? 'skillbridge' : 'default';

    const orderId = (body.razorpay_order_id || '').trim();
    const paymentId = (body.razorpay_payment_id || '').trim();
    const signature = (body.razorpay_signature || '').trim();

    if (!orderId || !paymentId || !signature) {
      return jsonResponse({ error: 'Missing Razorpay payment fields.' }, 400);
    }

    const isValid = verifyRazorpayCheckoutSignature(
      orderId,
      paymentId,
      signature,
      context.env,
      account
    );
    if (!isValid) {
      return jsonResponse({ error: 'Invalid payment signature.' }, 400);
    }

    const razorpay = getRazorpayClient(context.env, account);
    const payment = await razorpay.payments.fetch(paymentId);
    const notes = (payment.notes || {}) as Record<string, string>;
    const resolvedIsSkillBridge =
      isSkillBridgeMembership || notes.paymentType === 'skillbridge';

    const amountInr = Number(payment.amount || 0) / 100;
    const invoiceNumber = buildInvoiceNumber(
      paymentId,
      resolvedIsSkillBridge ? 'SB' : 'VW'
    );
    const issuedAtIST = formatISTDateTime();

    const studentName = (body.studentName || notes.studentName || 'Student').trim();
    const studentEmail = (
      body.studentEmail ||
      notes.studentEmail ||
      payment.email ||
      ''
    ).trim();
    const studentPhone = (
      body.studentPhone ||
      notes.studentPhone ||
      String(payment.contact || '')
    ).trim();
    const studentAddress = (
      body.studentAddress ||
      notes.studentAddress ||
      ''
    ).trim();
    const pinCode = (body.pinCode || notes.pinCode || '').trim();
    const cityState = (body.cityState || notes.cityState || '').trim();
    const country = (body.country || notes.country || '').trim();
    const gstin = (body.gstin || notes.gstin || '').trim().toUpperCase();
    const qualification = (body.qualification || notes.qualification || '').trim();
    const organization = (body.organization || notes.organization || '').trim();
    const courseTitle = (
      body.courseTitle ||
      notes.courseTitle ||
      (resolvedIsSkillBridge
        ? 'SkillBridge Membership (Valid till March 2027)'
        : 'Visionary Women Course')
    ).trim();
    const tierLabel = (body.tierLabel || notes.tierLabel || '').trim();

    if (!studentEmail) {
      return jsonResponse(
        { error: 'Email is missing; cannot dispatch receipt.' },
        400
      );
    }

    const promoCode = resolvedIsSkillBridge
      ? getPrimarySkillBridgeCode(context.env)
      : undefined;
    const invoiceItems = resolvedIsSkillBridge
      ? undefined
      : parseCartItems(body.cartItems, notes.cartItems);

    const emailResult = resolvedIsSkillBridge
      ? await sendSkillBridgeInvoiceEmails(
          {
            invoiceNumber,
            issuedAtIST,
            paymentId,
            orderId,
            promoCode: promoCode!,
            studentName,
            studentEmail,
            studentPhone,
            studentAddress,
            pinCode,
            cityState,
            country,
            gstin,
            qualification,
            organization,
            amountInr,
          },
          context.env,
          assetLoader
        )
      : await sendPaymentInvoiceEmails(
          {
            invoiceNumber,
            issuedAtIST,
            paymentId,
            orderId,
            studentName,
            studentEmail,
            studentPhone,
            studentAddress,
            pinCode,
            cityState,
            country,
            gstin,
            qualification,
            organization,
            courseTitle,
            tierLabel,
            amountInr,
            items: invoiceItems,
          },
          context.env,
          assetLoader
        );

    // Optional: also log to Google Sheets if configured
    const sheetsUrl =
      context.env.GOOGLE_SHEETS_URL || context.env.VITE_GOOGLE_SHEETS_URL;
    if (sheetsUrl && !sheetsUrl.includes('YOUR_SCRIPT_ID')) {
      try {
        await fetch(sheetsUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            formType: 'professional',
            fullName: studentName,
            email: studentEmail,
            phone: studentPhone,
            qualification:
              [qualification, organization].filter(Boolean).join(' | ') ||
              (resolvedIsSkillBridge ? 'SkillBridge Membership' : 'Course Enrollment'),
            community: resolvedIsSkillBridge
              ? `SkillBridge Membership (Code: ${promoCode})`
              : `${courseTitle}${tierLabel ? ` (${tierLabel})` : ''}`,
            message: `PAID INR ${amountInr} | Payment ID: ${paymentId} | Address: ${[studentAddress, cityState, pinCode ? `PIN ${pinCode}` : ''].filter(Boolean).join(', ')}`,
          }),
        });
      } catch (sheetErr) {
        console.warn('Google Sheets log skipped:', sheetErr);
      }
    }

    return jsonResponse({
      success: true,
      invoiceNumber,
      paymentId,
      orderId,
      amountInr,
      promoCode,
      emailResult,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Payment verification failed.';
    console.error('verify-payment error:', message);
    return jsonResponse({ error: message }, 500);
  }
};

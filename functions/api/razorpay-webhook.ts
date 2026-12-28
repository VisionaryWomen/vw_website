import {
  CfPagesFunction,
  createAssetLoader,
  jsonResponse,
  syncProcessEnv,
} from './_lib/cf.js';
import {
  buildInvoiceNumber,
  formatISTDateTime,
  verifyRazorpayWebhookSignature,
} from './_lib/razorpay.js';
import { sendPaymentInvoiceEmails } from './_lib/mailer.js';

/**
 * Razorpay Webhook safety net (`payment.captured`).
 * Ensures both Student & Team Member receive the Visionary Women(TM) PDF invoice
 * even if the user closes the browser immediately after paying.
 */
export const onRequest: CfPagesFunction = async (context) => {
  if (context.request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  syncProcessEnv(context.env);
  const assetLoader = createAssetLoader(context);

  try {
    const rawBody = await context.request.text();
    const signature = context.request.headers.get('x-razorpay-signature') || '';

    if (!signature || !verifyRazorpayWebhookSignature(rawBody, signature, context.env)) {
      return jsonResponse({ error: 'Invalid webhook signature' }, 401);
    }

    const event = JSON.parse(rawBody);
    if (event.event !== 'payment.captured') {
      return jsonResponse({ received: true, ignored: event.event });
    }

    const payment = event.payload?.payment?.entity;
    if (!payment?.id) {
      return jsonResponse({ error: 'Missing payment entity' }, 400);
    }

    const notes = (payment.notes || {}) as Record<string, string>;
    const studentEmail = (notes.studentEmail || payment.email || '').trim();
    if (!studentEmail) {
      return jsonResponse({
        received: true,
        skipped: 'No student email found on payment',
      });
    }

    const paymentId = String(payment.id);
    const orderId = String(payment.order_id || '-');
    const amountInr = Number(payment.amount || 0) / 100;

    await sendPaymentInvoiceEmails(
      {
        invoiceNumber: buildInvoiceNumber(paymentId),
        issuedAtIST: formatISTDateTime(),
        paymentId,
        orderId,
        studentName: (notes.studentName || 'Student').trim(),
        studentEmail,
        studentPhone: (notes.studentPhone || String(payment.contact || '')).trim(),
        studentAddress: (notes.studentAddress || '').trim(),
        pinCode: (notes.pinCode || '').trim(),
        cityState: (notes.cityState || '').trim(),
        country: (notes.country || '').trim(),
        gstin: (notes.gstin || '').trim(),
        qualification: (notes.qualification || '').trim(),
        organization: (notes.organization || '').trim(),
        courseTitle: (notes.courseTitle || 'Visionary Women Course').trim(),
        tierLabel: (notes.tierLabel || '').trim(),
        amountInr,
      },
      context.env,
      assetLoader
    );

    return jsonResponse({ received: true, processed: paymentId });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Webhook processing failed.';
    console.error('razorpay-webhook error:', message);
    return jsonResponse({ error: message }, 500);
  }
};

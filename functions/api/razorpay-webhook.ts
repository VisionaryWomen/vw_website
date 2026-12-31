import {
  CfPagesFunction,
  createAssetLoader,
  jsonResponse,
  syncProcessEnv,
} from './_lib/cf.js';
import {
  buildInvoiceNumber,
  formatISTDateTime,
  getPrimarySkillBridgeCode,
  getRazorpayClient,
  verifyRazorpayWebhookAccount,
} from './_lib/razorpay.js';
import {
  sendPaymentInvoiceEmails,
  sendSkillBridgeInvoiceEmails,
} from './_lib/mailer.js';
import type { InvoiceLineItem } from './_lib/invoice.js';

function parseCartItemsFromNote(notesCartItems?: string): InvoiceLineItem[] | undefined {
  if (!notesCartItems) return undefined;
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
  return undefined;
}

/**
 * Razorpay Webhook safety net (`payment.captured`).
 * Ensures both Student/Member & Team receive the official PDF invoice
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

    const webhookAccount = verifyRazorpayWebhookAccount(rawBody, signature, context.env);
    if (!signature || !webhookAccount) {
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

    let notes = (payment.notes || {}) as Record<string, string>;
    const paymentId = String(payment.id);
    const orderId = String(payment.order_id || '');

    if (orderId && (!notes.studentEmail || !notes.studentName)) {
      try {
        const accountForFetch =
          webhookAccount === 'skillbridge' || notes.paymentType === 'skillbridge'
            ? 'skillbridge'
            : 'default';
        const order = await getRazorpayClient(context.env, accountForFetch).orders.fetch(orderId);
        if (order?.notes) {
          notes = { ...order.notes, ...notes };
        }
      } catch (fetchErr) {
        console.warn('Webhook order notes fallback skipped:', fetchErr);
      }
    }

    const isSkillBridge =
      webhookAccount === 'skillbridge' || notes.paymentType === 'skillbridge';

    const studentEmail = (notes.studentEmail || payment.email || '').trim();
    if (!studentEmail) {
      return jsonResponse({
        received: true,
        skipped: 'No student email found on payment',
      });
    }

    const amountInr = Number(payment.amount || 0) / 100;
    const issuedAtIST = formatISTDateTime();
    const studentName = (notes.studentName || 'Student').trim();
    const studentPhone = (notes.studentPhone || String(payment.contact || '')).trim();
    const studentAddress = (notes.studentAddress || '').trim();
    const pinCode = (notes.pinCode || '').trim();
    const cityState = (notes.cityState || '').trim();
    const country = (notes.country || '').trim();
    const gstin = (notes.gstin || '').trim().toUpperCase();
    const qualification = (notes.qualification || '').trim();
    const organization = (notes.organization || '').trim();

    if (isSkillBridge) {
      await sendSkillBridgeInvoiceEmails(
        {
          invoiceNumber: buildInvoiceNumber(paymentId, 'SB'),
          issuedAtIST,
          paymentId,
          orderId: orderId || '-',
          promoCode: getPrimarySkillBridgeCode(context.env),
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
      );
    } else {
      await sendPaymentInvoiceEmails(
        {
          invoiceNumber: buildInvoiceNumber(paymentId, 'VW'),
          issuedAtIST,
          paymentId,
          orderId: orderId || '-',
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
          courseTitle: (notes.courseTitle || 'Visionary Women Course').trim(),
          tierLabel: (notes.tierLabel || '').trim(),
          amountInr,
          items: parseCartItemsFromNote(notes.cartItems),
        },
        context.env,
        assetLoader
      );
    }

    return jsonResponse({
      received: true,
      processed: paymentId,
      account: isSkillBridge ? 'skillbridge' : 'default',
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Webhook processing failed.';
    console.error('razorpay-webhook error:', message);
    return jsonResponse({ error: message }, 500);
  }
};

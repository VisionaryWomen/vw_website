import {
  CfPagesFunction,
  jsonResponse,
  readJsonBody,
  syncProcessEnv,
} from './_lib/cf.js';
import { formatISTDateTime } from './_lib/razorpay.js';
import { sendEnquiryEmails } from './_lib/mailer.js';

interface EnquiryEmailBody {
  formType?: string;
  submissionId?: string;
  submittedAt?: string;
  name?: string;
  email?: string;
  phone?: string;
  country?: string;
  gstin?: string;
  address?: string;
  company?: string;
  service?: string;
  qualification?: string;
  expertise?: string;
  message?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const onRequest: CfPagesFunction = async (context) => {
  if (context.request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  syncProcessEnv(context.env);

  try {
    const body = await readJsonBody<EnquiryEmailBody>(context.request);
    const formType =
      body.formType === 'business' || body.formType === 'professional'
        ? body.formType
        : null;

    if (!formType) {
      return jsonResponse(
        { error: 'Invalid formType. Expected "business" or "professional".' },
        400
      );
    }

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();

    if (!name || !email || !EMAIL_REGEX.test(email) || !phone) {
      return jsonResponse(
        { error: 'Valid name, email, and phone are required.' },
        400
      );
    }

    const result = await sendEnquiryEmails(
      {
        formType,
        submissionId: String(body.submissionId || '').trim() || undefined,
        submittedAtIST: String(body.submittedAt || '').trim() || formatISTDateTime(),
        name,
        email,
        phone,
        country: String(body.country || '').trim() || 'India',
        gstin: String(body.gstin || '').trim().toUpperCase() || undefined,
        address: String(body.address || '').trim() || undefined,
        company: String(body.company || '').trim() || undefined,
        service: String(body.service || '').trim() || undefined,
        qualification: String(body.qualification || '').trim() || undefined,
        expertise: String(body.expertise || '').trim() || undefined,
        message: String(body.message || '').trim() || undefined,
      },
      context.env
    );

    return jsonResponse({
      ok: true,
      userEmailId: result.userEmailId,
      teamEmailId: result.teamEmailId,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to send enquiry emails.';
    console.error('send-enquiry-emails error:', err);
    return jsonResponse({ error: message }, 500);
  }
};

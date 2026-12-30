import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ShieldCheck, FileText, RotateCcw } from 'lucide-react';
import { BRAND_INFO } from '../data/content';

export type PolicyType = 'privacy' | 'terms' | 'refund';

interface PolicyModalProps {
  isOpen: boolean;
  activePolicy: PolicyType;
  onSelectPolicy: (policy: PolicyType) => void;
  onClose: () => void;
}

export const PolicyModal: React.FC<PolicyModalProps> = ({
  isOpen,
  activePolicy,
  onSelectPolicy,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const tabs: { id: PolicyType; label: string; icon: React.ReactNode }[] = [
    {
      id: 'privacy',
      label: 'Privacy Policy',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    {
      id: 'terms',
      label: 'Terms & Conditions',
      icon: <FileText className="w-3.5 h-3.5" />,
    },
    {
      id: 'refund',
      label: 'Refund & Cancellation',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
    },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-brand-navy/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Legal & Compliance Policies"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-brand-border w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-brand-navy text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold">
              {BRAND_INFO.name} — Legal &amp; Policies
            </h2>
            <p className="text-xs text-white/75 mt-0.5">
              Compliance, Privacy, Terms &amp; Refund Guidelines
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy dialog"
            className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-brand-border bg-brand-bgAlt flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const isActive = activePolicy === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPolicy(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-brand-navy text-white shadow-sm'
                    : 'bg-white text-brand-text border border-brand-border hover:border-brand-navy/40'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto text-xs sm:text-sm text-brand-text space-y-4 leading-relaxed">
          {activePolicy === 'privacy' && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-brand-navy">Privacy Policy</h3>
              <p>
                <strong>{BRAND_INFO.name}</strong> respects your privacy and is committed to
                protecting the personal information you share with us when enrolling in our
                training programs, SkillBridge Network membership, or advisory services.
              </p>
              <h4 className="font-bold text-brand-navy pt-1">1. Information We Collect</h4>
              <p>
                We collect your name, email address, WhatsApp/phone number, billing address,
                country, postal/PIN code, educational/professional qualification, and GSTIN
                (if provided) solely to process enrollments, issue GST/tax invoices, and
                deliver course access and updates.
              </p>
              <h4 className="font-bold text-brand-navy pt-1">2. Payment Security</h4>
              <p>
                All domestic and international payments are processed securely through{' '}
                <strong>Razorpay</strong> (PCI-DSS compliant). We do not store your credit/debit
                card numbers, CVV, or banking credentials on our servers.
              </p>
              <h4 className="font-bold text-brand-navy pt-1">3. Data Usage &amp; Sharing</h4>
              <p>
                We never sell or rent your personal data. Information is used strictly for
                program communication, invoice generation, certificate issuance, and legal
                compliance. For privacy queries, email{' '}
                <a
                  href={`mailto:${BRAND_INFO.email}`}
                  className="text-brand-navy font-semibold underline"
                >
                  {BRAND_INFO.email}
                </a>
                .
              </p>
            </div>
          )}

          {activePolicy === 'terms' && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-brand-navy">Terms &amp; Conditions</h3>
              <p>
                By accessing this website and enrolling in courses, memberships, or advisory
                services offered by <strong>{BRAND_INFO.name}</strong>, you agree to the
                following terms:
              </p>
              <h4 className="font-bold text-brand-navy pt-1">1. Program &amp; Membership Access</h4>
              <p>
                Course enrollments and SkillBridge Network memberships are personal and
                non-transferable. Session recordings (where applicable) are provided for
                individual learning only and may not be redistributed, recorded, or resold.
              </p>
              <h4 className="font-bold text-brand-navy pt-1">2. Pricing &amp; International Payments</h4>
              <p>
                All listed fees are in Indian Rupees (INR). For international participants,
                payments are accepted via Razorpay-supported international cards (Visa,
                Mastercard, American Express); your issuing bank handles currency conversion at
                applicable exchange rates.
              </p>
              <h4 className="font-bold text-brand-navy pt-1">3. Governing Law</h4>
              <p>
                These terms are governed by the laws of India, with jurisdiction in Surat,
                Gujarat. Registered office: {BRAND_INFO.address}.
              </p>
            </div>
          )}

          {activePolicy === 'refund' && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-brand-navy">
                Refund &amp; Cancellation Policy
              </h3>
              <p>
                At <strong>{BRAND_INFO.name}</strong>, we strive to deliver high-quality
                practical training and professional programs.
              </p>
              <h4 className="font-bold text-brand-navy pt-1">1. Course &amp; Membership Fees</h4>
              <p>
                Fees paid for live/recorded online courses, workshops, and SkillBridge Network
                annual memberships are generally <strong>non-refundable</strong> once access,
                joining links, or member promo codes have been issued.
              </p>
              <h4 className="font-bold text-brand-navy pt-1">2. Duplicate or Failed Transactions</h4>
              <p>
                If an amount is debited twice due to a technical or gateway issue, or if a
                transaction fails after debit, the excess/failed amount is automatically
                refunded to the original payment method within <strong>5–7 business days</strong>{' '}
                (subject to bank/card issuer timelines, including for international cards).
              </p>
              <h4 className="font-bold text-brand-navy pt-1">3. Batch Transfers &amp; Support</h4>
              <p>
                In genuine emergencies before a batch commences, participants may request a
                one-time transfer to the next upcoming batch by writing to{' '}
                <a
                  href={`mailto:${BRAND_INFO.email}`}
                  className="text-brand-navy font-semibold underline"
                >
                  {BRAND_INFO.email}
                </a>{' '}
                or calling {BRAND_INFO.phone}.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

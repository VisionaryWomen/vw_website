import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowRight, Plus } from 'lucide-react';
import { useCart, parseCourseAmountInr } from '../context/CartContext';
import { COURSE_SECTIONS, CourseItem, isCourseLive } from '../data/courses';

interface CartDrawerProps {
  onCheckout: (courses: CourseItem[]) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onCheckout }) => {
  const {
    items,
    totalItems,
    subtotalInr,
    isCartOpen,
    closeCart,
    addItem,
    removeItem,
    clearCart,
  } = useCart();

  useEffect(() => {
    if (!isCartOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCartOpen, closeCart]);

  const companionCourses = useMemo(() => {
    if (items.length === 0 || items.length >= 3) return [];
    const inCartIds = new Set(items.map((i) => i.course.id));
    const all = COURSE_SECTIONS.flatMap((s) => s.courses);
    return all
      .filter((c) => !inCartIds.has(c.id) && parseCourseAmountInr(c) > 0)
      .slice(0, 2);
  }, [items]);

  if (!isCartOpen) return null;

  const handleBrowseCourses = () => {
    closeCart();
    const el = document.getElementById('courses');
    if (el) {
      const offset = el.getBoundingClientRect().top + window.pageYOffset - 72;
      window.scrollTo({ top: offset, behavior: 'smooth' });
    }
  };

  const handleProceedToCheckout = () => {
    if (items.length === 0) return;
    const selectedCourses = items.map((item) => item.course);
    closeCart();
    onCheckout(selectedCourses);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex justify-end bg-brand-text/30 backdrop-blur-[2px] animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      onClick={closeCart}
    >
      <aside
        className="relative w-full max-w-[420px] h-full bg-white text-brand-text shadow-2xl border-l border-brand-border flex flex-col animate-slideInRight"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Editorial Minimal Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-brand-border flex-shrink-0">
          <div className="flex items-baseline gap-2.5">
            <h2
              id="cart-drawer-title"
              className="text-lg font-semibold tracking-tight text-brand-navy"
            >
              Your Cart
            </h2>
            {totalItems > 0 && (
              <span className="text-xs font-medium text-brand-muted">
                {totalItems} {totalItems === 1 ? 'course' : 'courses'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {totalItems > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-brand-muted hover:text-brand-navy transition-colors"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={closeCart}
              aria-label="Close cart"
              className="w-8 h-8 rounded-full text-brand-muted hover:text-brand-navy hover:bg-brand-bgAlt flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {items.length === 0 ? (
            <div className="h-full min-h-[320px] flex flex-col items-start justify-center px-8 py-12">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-muted mb-2">
                Enrollment Bag
              </p>
              <h3 className="text-xl font-semibold text-brand-navy tracking-tight mb-2">
                Your cart is empty.
              </h3>
              <p className="text-sm text-brand-muted leading-relaxed mb-6 max-w-xs">
                Add one or more courses from our curriculum to enroll together with a single
                receipt.
              </p>
              <button
                type="button"
                onClick={handleBrowseCourses}
                className="inline-flex items-center gap-2 text-sm font-semibold text-brand-navy hover:text-brand-goldText transition-colors group"
              >
                <span>Browse curricula</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          ) : (
            <div>
              {/* Clean Hairline Item Rows */}
              <ul className="divide-y divide-brand-border px-6">
                {items.map(({ course, amountInr }) => {
                  const live = isCourseLive(course);
                  const durationText = live
                    ? course.duration
                    : course.recordedDuration || course.duration;

                  return (
                    <li key={course.id} className="py-5 first:pt-6">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-brand-muted mb-1">
                            {live ? 'Live Batch' : 'Pre-recorded'} · {durationText}
                          </p>
                          <h3 className="text-[15px] font-semibold text-brand-navy leading-snug">
                            {course.title}
                          </h3>
                          {course.priceNote && (
                            <p className="text-xs text-brand-muted mt-1.5">
                              {course.priceNote}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-end flex-shrink-0">
                          <span className="text-[15px] font-semibold tabular-nums text-brand-navy">
                            ₹{amountInr.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeItem(course.id)}
                            className="mt-2 text-xs font-medium text-brand-muted hover:text-red-600 transition-colors"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Curated Companion Courses (fills dead space thoughtfully) */}
              {companionCourses.length > 0 && (
                <div className="mt-2 px-6 py-5 bg-brand-bgAlt border-t border-brand-border">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-muted">
                      Frequently paired
                    </span>
                    <button
                      type="button"
                      onClick={handleBrowseCourses}
                      className="text-xs font-medium text-brand-navy hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {companionCourses.map((c) => {
                      const price = parseCourseAmountInr(c);
                      return (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-3 bg-white rounded-lg border border-brand-border px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-brand-navy truncate">
                              {c.title}
                            </p>
                            <p className="text-[11px] text-brand-muted tabular-nums mt-0.5">
                              ₹{price.toLocaleString('en-IN')} ·{' '}
                              {isCourseLive(c) ? 'Live' : c.recordedDuration || c.duration}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addItem(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-brand-navy border border-brand-border hover:border-brand-navy hover:bg-brand-bgAlt transition-colors flex-shrink-0"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Editorial Footer */}
        {items.length > 0 && (
          <div className="px-6 py-5 bg-white border-t border-brand-border space-y-4 flex-shrink-0">
            <p className="text-xs text-brand-muted leading-relaxed">
              Have a <span className="font-medium text-brand-text">SkillBridge</span> or{' '}
              <span className="font-medium text-brand-text">Wing Member</span> code? Apply it on
              the next step.
            </p>

            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-brand-muted">Subtotal</span>
              <span className="text-xl font-bold tabular-nums text-brand-navy">
                ₹{subtotalInr.toLocaleString('en-IN')}
              </span>
            </div>

            <button
              type="button"
              onClick={handleProceedToCheckout}
              className="w-full bg-brand-navy hover:bg-[#0f1f3d] text-white py-3.5 px-5 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold transition-all active:scale-[0.99] shadow-sm"
            >
              <span>Proceed to Enrollment</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-[11px] text-brand-muted text-center">
              Instant PDF receipt · Secured by Razorpay
            </p>
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
};

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ShoppingCart,
  Trash2,
  ArrowRight,
  Clock,
  BadgePercent,
  Sparkles,
  CreditCard,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { CourseItem, isCourseLive } from '../data/courses';

interface CartDrawerProps {
  onCheckout: (courses: CourseItem[]) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onCheckout }) => {
  const { items, totalItems, subtotalInr, isCartOpen, closeCart, removeItem, clearCart } =
    useCart();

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
      className="fixed inset-0 z-[90] flex justify-end bg-brand-navy/60 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      onClick={closeCart}
    >
      <aside
        className="relative w-full max-w-md h-full bg-white text-brand-text shadow-2xl border-l border-brand-border flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-navy-gradient text-white border-b-2 border-brand-gold flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-brand-gold">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <div>
              <h2 id="cart-drawer-title" className="text-base font-bold text-white leading-tight">
                Course Cart
              </h2>
              <p className="text-xs text-white/75">
                {totalItems === 0
                  ? 'No courses added yet'
                  : `${totalItems} ${totalItems === 1 ? 'course' : 'courses'} selected`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-brand-bgAlt/50">
          {items.length === 0 ? (
            <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-4 py-10">
              <div className="w-16 h-16 rounded-2xl bg-brand-navy/8 border border-brand-navy/15 text-brand-navy flex items-center justify-center mb-4">
                <ShoppingCart className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-brand-navy mb-1.5">
                Your course cart is empty
              </h3>
              <p className="text-xs sm:text-sm text-brand-muted max-w-xs mb-5 leading-relaxed">
                Explore our practical AI, Cloud Accounting, Data Analytics, and GST courses and add
                them to enroll together.
              </p>
              <button
                type="button"
                onClick={handleBrowseCourses}
                className="btn-gold inline-flex items-center gap-2 text-sm px-5 py-2.5"
              >
                <span>Browse Courses</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            items.map(({ course, amountInr }) => {
              const live = isCourseLive(course);
              const durationText = live
                ? course.duration
                : course.recordedDuration || course.duration;

              return (
                <div
                  key={course.id}
                  className="bg-white rounded-xl border border-brand-border p-4 shadow-sm hover:border-brand-navy/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            live
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-brand-bgAlt text-brand-muted border border-brand-border'
                          }`}
                        >
                          {live ? 'Live Batch' : 'Pre-recorded'}
                        </span>
                        {course.badge && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-gold/15 text-brand-navy border border-brand-gold/30">
                            {course.badge}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-brand-navy leading-snug">
                        {course.title}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-brand-muted">
                        <Clock className="w-3.5 h-3.5 text-brand-gold flex-shrink-0" />
                        <span className="truncate">{durationText}</span>
                      </div>

                      {course.priceNote && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                          <BadgePercent className="w-3 h-3 flex-shrink-0" />
                          <span>{course.priceNote}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-end justify-between gap-3 flex-shrink-0">
                      <span className="text-sm font-extrabold text-brand-navy">
                        ₹{amountInr.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(course.id)}
                        aria-label={`Remove ${course.title} from cart`}
                        className="p-2 rounded-lg text-brand-muted hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-4 sm:p-5 bg-white border-t border-brand-border space-y-3.5 flex-shrink-0">
            <div className="flex items-start gap-2 rounded-xl bg-brand-navy/5 border border-brand-navy/10 px-3 py-2 text-[11px] text-brand-navy">
              <Sparkles className="w-3.5 h-3.5 text-brand-gold flex-shrink-0 mt-0.5" />
              <span>
                Have a <strong>SkillBridge (50% OFF)</strong> or <strong>Wing Member (25% OFF)</strong>{' '}
                code? Apply it on the next step.
              </span>
            </div>

            <div className="flex items-baseline justify-between pt-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                Subtotal ({totalItems} {totalItems === 1 ? 'course' : 'courses'})
              </span>
              <span className="text-xl font-extrabold text-brand-navy">
                ₹{subtotalInr.toLocaleString('en-IN')}
              </span>
            </div>

            <button
              type="button"
              onClick={handleProceedToCheckout}
              className="w-full btn-gold py-3 px-5 inline-flex items-center justify-center gap-2 text-sm font-bold"
            >
              <CreditCard className="w-4 h-4" />
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={handleBrowseCourses}
                className="text-xs font-semibold text-brand-navy hover:underline"
              >
                + Add more courses
              </button>
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-semibold text-brand-muted hover:text-red-600 transition-colors"
              >
                Clear cart
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
};

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { COURSE_SECTIONS, CourseItem } from '../data/courses';

const CART_STORAGE_KEY = 'vw_course_cart_v1';

/**
 * Extracts the primary numeric INR price from a CourseItem's formatted price string.
 */
export function parseCourseAmountInr(course: CourseItem): number {
  const match = course.price.match(/₹\s*([\d,]+)/);
  if (!match) return 0;
  const parsed = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export interface CartItem {
  course: CourseItem;
  amountInr: number;
  addedAt: number;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotalInr: number;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  addItem: (course: CourseItem) => void;
  removeItem: (courseId: string) => void;
  removeItems: (courseIds: string[]) => void;
  clearCart: () => void;
  isInCart: (courseId: string) => boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

const ALL_COURSES_MAP = new Map<string, CourseItem>(
  COURSE_SECTIONS.flatMap((section) => section.courses).map((c) => [c.id, c])
);

function loadInitialCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const restored: CartItem[] = [];
    const seen = new Set<string>();
    for (const entry of parsed) {
      const id = typeof entry?.id === 'string' ? entry.id : entry?.course?.id;
      if (!id || seen.has(id)) continue;
      const freshCourse = ALL_COURSES_MAP.get(id);
      if (!freshCourse) continue;
      const amountInr = parseCourseAmountInr(freshCourse);
      if (amountInr <= 0) continue;
      seen.add(id);
      restored.push({
        course: freshCourse,
        amountInr,
        addedAt: typeof entry?.addedAt === 'number' ? entry.addedAt : Date.now(),
      });
    }
    return restored;
  } catch {
    return [];
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(loadInitialCart);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    try {
      const serializable = items.map((item) => ({
        id: item.course.id,
        addedAt: item.addedAt,
      }));
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [items]);

  const openCart = useCallback(() => setIsCartOpen(true), []);
  const closeCart = useCallback(() => setIsCartOpen(false), []);
  const toggleCart = useCallback(() => setIsCartOpen((prev) => !prev), []);

  const addItem = useCallback((course: CourseItem) => {
    const amountInr = parseCourseAmountInr(course);
    if (amountInr <= 0) return;
    setItems((prev) => {
      if (prev.some((item) => item.course.id === course.id)) {
        return prev;
      }
      return [...prev, { course, amountInr, addedAt: Date.now() }];
    });
  }, []);

  const removeItem = useCallback((courseId: string) => {
    setItems((prev) => prev.filter((item) => item.course.id !== courseId));
  }, []);

  const removeItems = useCallback((courseIds: string[]) => {
    if (courseIds.length === 0) return;
    const toRemove = new Set(courseIds);
    setItems((prev) => prev.filter((item) => !toRemove.has(item.course.id)));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const isInCart = useCallback(
    (courseId: string) => items.some((item) => item.course.id === courseId),
    [items]
  );

  const subtotalInr = useMemo(
    () => items.reduce((sum, item) => sum + item.amountInr, 0),
    [items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalItems: items.length,
      subtotalInr,
      isCartOpen,
      openCart,
      closeCart,
      toggleCart,
      addItem,
      removeItem,
      removeItems,
      clearCart,
      isInCart,
    }),
    [
      items,
      subtotalInr,
      isCartOpen,
      openCart,
      closeCart,
      toggleCart,
      addItem,
      removeItem,
      removeItems,
      clearCart,
      isInCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}

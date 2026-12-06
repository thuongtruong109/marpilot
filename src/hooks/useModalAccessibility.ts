'use client';

import { useEffect } from 'react';

const FOCUSABLE =
  'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Applies to existing custom overlays and responsive inspector drawers. Native dialogs retain browser behavior. */
export function useModalAccessibility() {
  useEffect(() => {
    let active: HTMLElement | null = null;
    let release = () => {};
    const sync = () => {
      const dialogs = [
        ...document.querySelectorAll<HTMLElement>(
          '[role="dialog"][aria-modal="true"]'
        ),
      ].filter((el) => el.getClientRects().length);
      const next = dialogs.at(-1) ?? null;
      if (next === active) return;
      release();
      active = next;
      if (!next) {
        release = () => {};
        return;
      }
      const previous = document.activeElement as HTMLElement | null;
      const overflow = document.body.style.overflow;
      const hidden: {
        element: HTMLElement;
        inert: boolean;
        aria: string | null;
      }[] = [];
      let ancestor: HTMLElement = next;
      while (ancestor.parentElement) {
        for (const sibling of ancestor.parentElement.children) {
          if (
            sibling === ancestor ||
            !(sibling instanceof HTMLElement) ||
            ['SCRIPT', 'STYLE'].includes(sibling.tagName)
          )
            continue;
          hidden.push({
            element: sibling,
            inert: sibling.inert,
            aria: sibling.getAttribute('aria-hidden'),
          });
          sibling.inert = true;
          sibling.setAttribute('aria-hidden', 'true');
        }
        ancestor = ancestor.parentElement;
        if (ancestor === document.body) break;
      }
      document.body.style.overflow = 'hidden';
      const focus = () => {
        const candidate = [
          ...next.querySelectorAll<HTMLElement>(FOCUSABLE),
        ].find((el) => el.getClientRects().length);
        if (candidate) candidate.focus();
        else {
          next.tabIndex = -1;
          next.focus();
        }
      };
      focus();
      const trap = (event: KeyboardEvent) => {
        if (event.key !== 'Tab' || document.querySelector('dialog[open]'))
          return;
        const controls = [
          ...next.querySelectorAll<HTMLElement>(FOCUSABLE),
        ].filter((el) => el.getClientRects().length && !el.inert);
        const first = controls[0],
          last = controls.at(-1);
        if (!first) {
          event.preventDefault();
          focus();
        } else if (!next.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      };
      document.addEventListener('keydown', trap, true);
      release = () => {
        document.removeEventListener('keydown', trap, true);
        for (const item of hidden) {
          item.element.inert = item.inert;
          if (item.aria === null) item.element.removeAttribute('aria-hidden');
          else item.element.setAttribute('aria-hidden', item.aria);
        }
        document.body.style.overflow = overflow;
        if (previous?.isConnected && !previous.closest('[inert]'))
          previous.focus();
      };
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal'],
    });
    sync();
    return () => {
      observer.disconnect();
      release();
    };
  }, []);
}

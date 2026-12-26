import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, AlertTriangle, CheckCircle2, X } from 'lucide-react';

/**
 * Reactive prefers-reduced-motion hook (guards safely if matchMedia is absent).
 */
export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReduced(e.matches);
    setReduced(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

/**
 * Keep a conditionally rendered element mounted through its exit animation.
 * phase: 'closed' | 'enter' | 'open' | 'exit'
 */
export function usePresence(open, exitMs = 210) {
  const reduced = usePrefersReducedMotion();
  const effectiveExitMs = reduced ? Math.min(exitMs, 115) : exitMs;
  const [state, setState] = useState(() => ({
    mounted: Boolean(open),
    phase: open ? 'open' : 'closed'
  }));
  const mountedRef = useRef(Boolean(open));
  const timerRef = useRef(null);
  const rafRef = useRef(null);
  const raf2Ref = useRef(null);

  useEffect(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (raf2Ref.current) { cancelAnimationFrame(raf2Ref.current); raf2Ref.current = null; }

    if (open) {
      let alreadyMounted = mountedRef.current;
      mountedRef.current = true;
      setState((prev) => {
        if (prev.phase === 'open') return prev;
        // If reopening mid-exit, promote directly to 'open' so CSS reverses smoothly from current frame.
        if (prev.phase === 'exit') return { mounted: true, phase: 'open' };
        return { mounted: true, phase: 'enter' };
      });
      if (alreadyMounted) return undefined;
      let settled = false;
      const promote = () => {
        if (settled) return;
        settled = true;
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
        if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
        if (raf2Ref.current) { cancelAnimationFrame(raf2Ref.current); raf2Ref.current = null; }
        setState({ mounted: true, phase: 'open' });
      };
      rafRef.current = requestAnimationFrame(() => {
        raf2Ref.current = requestAnimationFrame(promote);
      });
      // Fallback ensures occluded/throttled WebViews never leave entering UI stuck at opacity: 0.
      timerRef.current = setTimeout(promote, 28);
      return () => {
        settled = true;
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
        if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
        if (raf2Ref.current) { cancelAnimationFrame(raf2Ref.current); raf2Ref.current = null; }
      };
    }

    if (!mountedRef.current) return undefined;

    setState((prev) => {
      if (!prev.mounted || prev.phase === 'closed') return prev;
      return { mounted: true, phase: 'exit' };
    });
    timerRef.current = setTimeout(() => {
      mountedRef.current = false;
      setState({ mounted: false, phase: 'closed' });
    }, effectiveExitMs);

    return () => {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
      if (raf2Ref.current) { cancelAnimationFrame(raf2Ref.current); raf2Ref.current = null; }
    };
  }, [open, effectiveExitMs]);

  return state;
}

/**
 * Smooth CSS grid-row collapse/expand with exit snapshot preservation.
 * Works on Electron 35 (Chromium 134), Android WebView, macOS WKWebView, Firefox & Safari.
 */
export function AnimatedCollapse({
  show,
  exitMs = 210,
  className = '',
  innerClassName = '',
  children
}) {
  const { mounted, phase } = usePresence(show, exitMs);
  const lastChildrenRef = useRef(children);
  if (show) lastChildrenRef.current = children;

  const isExpanded = phase === 'open';
  const isClosing = phase === 'exit';

  // React 18 doesn't serialize boolean `inert` reliably; attach via ref when collapsing.
  const wrapRef = useRef(null);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (isClosing || phase === 'closed') el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }, [isClosing, phase, mounted]);

  if (!mounted) return null;

  return (
    <div
      ref={wrapRef}
      data-state={isExpanded ? 'open' : isClosing ? 'closing' : 'entering'}
      aria-hidden={isClosing ? 'true' : undefined}
      className={`vd-collapse ${isExpanded ? 'is-open' : ''} ${className}`}
      style={{ '--vd-collapse-exit': `${exitMs}ms` }}
    >
      <div className={`vd-collapse-inner ${isExpanded ? 'is-open' : ''} ${innerClassName}`}>
        {show ? children : lastChildrenRef.current}
      </div>
    </div>
  );
}

/* Lazy probe per Modern Web Guidance for discrete `display` transition (Firefox 129+ reports supports=true without animating) */
let cachedDisplayTransitionSupport;
function canTransitionDisplay() {
  if (cachedDisplayTransitionSupport !== undefined) return cachedDisplayTransitionSupport;
  if (typeof window === 'undefined' || !window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransitionSupport;
}

function supportsTopLayerExit() {
  return typeof window !== 'undefined' && Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

/**
 * Shared native <dialog> animation & light-dismiss controller.
 * - Uses native top-layer allow-discrete + overlay transitions in Chromium 117+ / Electron 35.
 * - Uses `data-closing` + getAnimations() fallback in Firefox / Safari WebView.
 * - Protects open CustomSelect popovers from triggering dialog light-dismiss or Escape close.
 */
export function useAnimatedDialog(dialogRef, open, onClose) {
  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);
  onCloseRef.current = onClose;

  const requestAnimatedClose = useCallback(async () => {
    const dlg = dialogRef.current;
    if (!dlg || !dlg.open || closingRef.current) return;

    if (!supportsTopLayerExit()) {
      closingRef.current = true;
      dlg.setAttribute('data-closing', '');
      const anims = dlg.getAnimations ? dlg.getAnimations({ subtree: true }) : [];
      if (anims.length > 0) {
        await Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 420))
        ]);
      }
      if (!dlg.hasAttribute('data-closing')) {
        closingRef.current = false;
        return;
      }
      dlg.removeAttribute('data-closing');
      closingRef.current = false;
    }

    if (dlg.open) dlg.close();
  }, [dialogRef]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      closingRef.current = false;
      dlg.removeAttribute('data-closing');
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      requestAnimatedClose();
    }
  }, [dialogRef, open, requestAnimatedClose]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return undefined;

    const handleCancel = (e) => {
      // Never close the modal if an open (non-exiting) custom select popup inside it is active.
      const activeMenu = dlg.querySelector('[data-vd-select-menu]:not([data-state="closing"])');
      if (activeMenu) {
        e.preventDefault();
        activeMenu.dispatchEvent(new CustomEvent('vd-select-close', { bubbles: false }));
        return;
      }
      if (!supportsTopLayerExit()) {
        e.preventDefault();
        requestAnimatedClose();
      }
    };

    const handleClose = () => {
      closingRef.current = false;
      dlg.removeAttribute('data-closing');
      onCloseRef.current?.();
    };

    // Light-dismiss fallback for browsers without native closedby support
    const needsLightDismiss = !('closedBy' in HTMLDialogElement.prototype);
    let pressedBackdrop = false;
    const isBackdropEvent = (e) => {
      if (e.target !== dlg) return false;
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e) => {
      pressedBackdrop = isBackdropEvent(e);
    };
    const onPointerUp = (e) => {
      if (!pressedBackdrop) return;
      pressedBackdrop = false;
      if (isBackdropEvent(e) && !dlg.querySelector('[data-vd-select-menu]:not([data-state="closing"])')) {
        requestAnimatedClose();
      }
    };

    dlg.addEventListener('cancel', handleCancel);
    dlg.addEventListener('close', handleClose);
    if (needsLightDismiss) {
      dlg.addEventListener('pointerdown', onPointerDown);
      dlg.addEventListener('pointerup', onPointerUp);
    }

    return () => {
      dlg.removeEventListener('cancel', handleCancel);
      dlg.removeEventListener('close', handleClose);
      if (needsLightDismiss) {
        dlg.removeEventListener('pointerdown', onPointerDown);
        dlg.removeEventListener('pointerup', onPointerUp);
      }
    };
  }, [dialogRef, requestAnimatedClose]);

  return requestAnimatedClose;
}

/**
 * Sliding pill indicator for horizontal navigation bars and segmented controls.
 * Measures the active button inside containerRef and animates with compositor transform.
 */
export function useSlidingIndicator(containerRef, activeKey, itemSelector = '[data-nav-active="true"]') {
  const [box, setBox] = useState({ x: 0, y: 0, w: 0, h: 0, visible: false, ready: false });
  const readyRef = useRef(false);

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const activeEl = container.querySelector(itemSelector);
    if (!activeEl) {
      setBox((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const cRect = container.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    if (cRect.width === 0 || aRect.width === 0) return;
    const next = {
      x: aRect.left - cRect.left + container.scrollLeft,
      y: aRect.top - cRect.top + container.scrollTop,
      w: aRect.width,
      h: aRect.height,
      visible: true,
      ready: readyRef.current
    };
    setBox(next);
    if (!readyRef.current) {
      requestAnimationFrame(() => {
        readyRef.current = true;
        setBox((prev) => (prev.ready ? prev : { ...prev, ready: true }));
      });
    }
  }, [containerRef, itemSelector]);

  useLayoutEffect(() => {
    measure();
  }, [measure, activeKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measure());
      ro.observe(container);
    }
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    if (document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [containerRef, measure]);

  return box;
}

/**
 * Custom accessible animated dropdown replacement for <select>.
 * Delivers smooth open/close animations on Electron 35 (Chromium 134),
 * Android WebView, macOS WKWebView, Firefox, and Safari where `appearance: base-select`
 * is unsupported.
 */
export function CustomSelect({
  id,
  name,
  value,
  onChange,
  options = [],
  disabled = false,
  className = '',
  ariaLabel,
  ariaLabelledBy,
  placeholder = '—',
  align = 'left'
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const listRef = useRef(null);
  const typeBufferRef = useRef({ str: '', ts: 0 });
  const reactId = useId();
  const triggerId = id || `vd-sel-${reactId.replace(/:/g, '')}`;

  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [menuStyle, setMenuStyle] = useState({ top: 0, left: 0, minWidth: 120, maxHeight: 260, placement: 'bottom', posBottom: null, relToDialog: false });
  const [portalTarget, setPortalTarget] = useState(() => (typeof document !== 'undefined' ? document.body : null));

  const { mounted, phase } = usePresence(open, 155);
  const isMenuOpen = phase === 'open';
  const isMenuClosing = phase === 'exit';

  const supportsPopover = useMemo(
    () => typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover'),
    []
  );

  const selectedIndex = useMemo(
    () => options.findIndex((o) => String(o.value) === String(value)),
    [options, value]
  );
  const selectedOpt = selectedIndex >= 0 ? options[selectedIndex] : null;
  const listboxId = `${triggerId}-listbox`;

  const computePosition = useCallback((measuredHeight) => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    const edgePad = 8;

    const estItemH = 34;
    const naturalH = measuredHeight && measuredHeight > 0 ? measuredHeight + 10 : options.length * estItemH + 10;
    const desiredH = Math.min(260, naturalH);
    const spaceBelow = vh - rect.bottom - gap - edgePad;
    const spaceAbove = rect.top - gap - edgePad;
    const openUp = spaceBelow < desiredH && spaceAbove > spaceBelow;
    const maxHeight = Math.max(96, Math.min(260, openUp ? spaceAbove : spaceBelow));

    const minWidth = Math.min(Math.max(rect.width, 112), vw - edgePad * 2);
    let left = align === 'right' ? rect.right - minWidth : rect.left;
    left = Math.max(edgePad, Math.min(left, vw - minWidth - edgePad));

    // When popover API is unavailable and we portal into a <dialog>, only offset coordinates
    // relative to the dialog's padding box if the dialog actually creates a fixed containing block
    // (e.g. transform/filter/backdrop-filter/perspective/contain). Under prefers-reduced-motion: reduce,
    // dialog.vd-dialog has transform: none, so position: fixed stays viewport-relative!
    const dlg = trigger.closest('dialog');
    if (!supportsPopover && dlg) {
      const cs = getComputedStyle(dlg);
      const createsContainingBlock =
        (cs.transform && cs.transform !== 'none')
        || (cs.translate && cs.translate !== 'none')
        || (cs.scale && cs.scale !== 'none')
        || (cs.rotate && cs.rotate !== 'none')
        || (cs.filter && cs.filter !== 'none')
        || (cs.perspective && cs.perspective !== 'none')
        || /\b(paint|layout|strict|content)\b/.test(cs.contain || '')
        || /\b(transform|filter|perspective)\b/.test(cs.willChange || '');
      if (createsContainingBlock) {
        const dr = dlg.getBoundingClientRect();
        const originLeft = dr.left + (dlg.clientLeft || 0);
        const originTop = dr.top + (dlg.clientTop || 0);
        const innerW = dlg.clientWidth || dr.width;
        const innerH = dlg.clientHeight || dr.height;
        const relMinW = Math.min(minWidth, Math.max(104, innerW - edgePad * 2));
        const relLeft = Math.max(edgePad, Math.min(left - originLeft, innerW - relMinW - edgePad));
        const dlgSpaceBelow = originTop + innerH - rect.bottom - gap - edgePad;
        const dlgSpaceAbove = rect.top - originTop - gap - edgePad;
        const relOpenUp = dlgSpaceBelow < desiredH && dlgSpaceAbove > dlgSpaceBelow;
        const relMaxH = Math.max(88, Math.min(240, relOpenUp ? dlgSpaceAbove : dlgSpaceBelow));
        setMenuStyle({
          top: relOpenUp ? 0 : Math.max(edgePad, rect.bottom - originTop + gap),
          posBottom: relOpenUp ? Math.max(edgePad, originTop + innerH - (rect.top - gap)) : null,
          left: relLeft,
          minWidth: relMinW,
          maxHeight: relMaxH,
          placement: relOpenUp ? 'top' : 'bottom',
          relToDialog: true
        });
        return;
      }
    }

    setMenuStyle({
      top: openUp ? rect.top - gap : rect.bottom + gap,
      posBottom: openUp ? Math.max(edgePad, vh - (rect.top - gap)) : null,
      left,
      minWidth,
      maxHeight,
      placement: openUp ? 'top' : 'bottom',
      relToDialog: false
    });
  }, [options.length, align, supportsPopover]);

  // Pick nearest <dialog> ancestor so the popup stays inside the modal's top-layer & inert scope.
  const openMenu = useCallback((initialIndex) => {
    if (disabled) return;
    const trigger = triggerRef.current;
    if (trigger) {
      const dlg = trigger.closest('dialog');
      setPortalTarget(dlg || document.body);
    }
    computePosition();
    const fallbackIdx = selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled);
    setActiveIdx(initialIndex != null ? initialIndex : fallbackIdx);
    setOpen(true);
  }, [disabled, computePosition, selectedIndex, options]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const commitOption = useCallback((idx) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    onChange?.(opt.value);
    closeMenu(true);
  }, [options, onChange, closeMenu]);

  // Promote menu into top layer via popover="manual" when supported so overflow containers never clip it.
  useLayoutEffect(() => {
    const menuEl = menuRef.current;
    if (!mounted || !menuEl || !supportsPopover) return undefined;
    try {
      if (!menuEl.matches(':popover-open')) menuEl.showPopover();
    } catch {}
    return () => {
      try {
        if (menuEl.matches(':popover-open')) menuEl.hidePopover();
      } catch {}
    };
  }, [mounted, supportsPopover, portalTarget]);

  // Re-measure actual rendered menu height after mount so wrapped options flip accurately at zoom/small viewports.
  useLayoutEffect(() => {
    if (!open || !mounted || !listRef.current) return;
    computePosition(listRef.current.scrollHeight);
  }, [open, mounted, computePosition, options.length]);

  // Close orphaned open dropdown if enclosing <dialog> closes programmatically.
  useEffect(() => {
    if (!open || !(portalTarget instanceof HTMLDialogElement)) return undefined;
    const onDlgClose = () => setOpen(false);
    portalTarget.addEventListener('close', onDlgClose);
    return () => portalTarget.removeEventListener('close', onDlgClose);
  }, [open, portalTarget]);

  // Re-measure after opening and keep tethered on scroll / resize.
  useEffect(() => {
    if (!open) return undefined;
    computePosition(listRef.current?.scrollHeight);
    let raf = null;
    const reposition = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        const trigger = triggerRef.current;
        if (!trigger) return;
        const r = trigger.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) {
          setOpen(false);
          return;
        }
        computePosition(listRef.current?.scrollHeight);
      });
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open, computePosition]);

  // Keep active option scrolled into view inside the listbox.
  useEffect(() => {
    if (!open || activeIdx < 0 || !listRef.current) return;
    const activeEl = listRef.current.querySelector(`[data-opt-idx="${activeIdx}"]`);
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIdx]);

  // Outside pointer dismissal + Escape key + dialog cancel forwarding (without closing parent <dialog>).
  useEffect(() => {
    if (!open) return undefined;
    const menuEl = menuRef.current;
    const onPointerDown = (e) => {
      if (triggerRef.current?.contains(e.target)) return;
      if (menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      }
    };
    const onSelectClose = () => closeMenu(true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    menuEl?.addEventListener('vd-select-close', onSelectClose);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      menuEl?.removeEventListener('vd-select-close', onSelectClose);
    };
  }, [open, closeMenu, mounted]);

  const moveActive = (dir) => {
    if (!options.length) return;
    let next = activeIdx < 0 ? (dir > 0 ? 0 : options.length - 1) : activeIdx;
    for (let i = 0; i < options.length; i += 1) {
      next = (next + dir + options.length) % options.length;
      if (!options[next].disabled) {
        setActiveIdx(next);
        return;
      }
    }
  };

  const handleTypeAhead = (key) => {
    const now = Date.now();
    const buf = now - typeBufferRef.current.ts > 650 ? key : typeBufferRef.current.str + key;
    typeBufferRef.current = { str: buf, ts: now };
    const locale = typeof document !== 'undefined' && document.documentElement?.lang ? document.documentElement.lang : undefined;
    const needle = buf.toLocaleLowerCase(locale);
    const found = options.findIndex((o) => !o.disabled && String(o.label).toLocaleLowerCase(locale).startsWith(needle));
    if (found >= 0) {
      if (!open) openMenu(found);
      else setActiveIdx(found);
    }
  };

  const handleTriggerKeyDown = (e) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) openMenu(selectedIndex >= 0 ? selectedIndex : 0);
      else moveActive(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) openMenu(selectedIndex >= 0 ? selectedIndex : options.length - 1);
      else moveActive(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (!open) openMenu(first);
      else setActiveIdx(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      let last = -1;
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i].disabled) { last = i; break; }
      }
      if (!open) openMenu(last);
      else setActiveIdx(last);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) openMenu();
      else if (activeIdx >= 0) commitOption(activeIdx);
    } else if (e.key === 'Tab' && open) {
      setOpen(false);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      handleTypeAhead(e.key);
    }
  };

  const menuTransformStyle = menuStyle.placement === 'top'
    ? { bottom: `${menuStyle.posBottom ?? Math.max(8, window.innerHeight - menuStyle.top)}px`, top: 'auto', transformOrigin: 'bottom center' }
    : { top: `${menuStyle.top}px`, bottom: 'auto', transformOrigin: 'top center' };

  const menuNode = mounted ? (
    <div
      ref={menuRef}
      data-vd-select-menu=""
      data-placement={menuStyle.placement}
      data-state={isMenuOpen ? 'open' : isMenuClosing ? 'closing' : 'entering'}
      {...(supportsPopover ? { popover: 'manual' } : {})}
      onPointerDown={(e) => e.stopPropagation()}
      className="vd-select-menu"
      style={{
        ...menuTransformStyle,
        left: `${menuStyle.left}px`,
        minWidth: `${menuStyle.minWidth}px`,
        maxWidth: menuStyle.relToDialog
          ? 'calc(100% - 16px)'
          : 'calc(100vw - 16px)'
      }}
    >
      <div
        ref={listRef}
        id={listboxId}
        role="listbox"
        aria-label={ariaLabel}
        aria-labelledby={!ariaLabel ? (ariaLabelledBy || triggerId) : undefined}
        className="vd-select-list"
        style={{ maxHeight: `${menuStyle.maxHeight}px` }}
      >
        {options.map((opt, idx) => {
          const isSelected = String(opt.value) === String(value);
          const isActive = idx === activeIdx;
          return (
            <button
              key={`${String(opt.value)}-${idx}`}
              id={`${listboxId}-opt-${idx}`}
              data-opt-idx={idx}
              type="button"
              role="option"
              tabIndex={-1}
              disabled={opt.disabled}
              aria-selected={isSelected}
              onMouseEnter={() => { if (!opt.disabled) setActiveIdx(idx); }}
              onClick={(e) => { e.stopPropagation(); commitOption(idx); }}
              className={`vd-select-opt${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
            >
              <span className="truncate">{opt.label}</span>
              {isSelected && <Check size={14} className="shrink-0 text-[var(--vd-accent)]" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        name={name}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={mounted ? listboxId : undefined}
        aria-activedescendant={open && activeIdx >= 0 ? `${listboxId}-opt-${activeIdx}` : undefined}
        data-open={open ? 'true' : 'false'}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`vd-input vd-select-trigger ${className}`}
      >
        <span className={`truncate text-left ${selectedOpt ? '' : 'text-[var(--vd-ink-muted)]'}`}>
          {selectedOpt ? selectedOpt.label : placeholder}
        </span>
        <ChevronDown size={14} className={`vd-select-chevron shrink-0 ${open ? 'is-open' : ''}`} aria-hidden="true" />
      </button>
      {menuNode && portalTarget ? createPortal(menuNode, portalTarget) : null}
    </>
  );
}

/**
 * Floating accessible toast notification with enter & exit animations,
 * hover/focus pause timer, and subtle progress drain bar.
 */
export function ToastHost({ toast, onDismiss, lang = 'tr', durationMs = 4200 }) {
  const tr = lang === 'tr';
  const [deferredBlocked, setDeferredBlocked] = useState(false);
  const lastToastRef = useRef(toast);
  const prevFocusRef = useRef(null);
  const toastElRef = useRef(null);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);

  // Track open modal <dialog> so background toasts defer cleanly until modal closes (per Modern Web Guidance).
  useEffect(() => {
    if (typeof document === 'undefined' || !toast) { setDeferredBlocked(false); return undefined; }
    const hasOpenModal = () => Boolean(document.querySelector('dialog[open]:not([data-closing])'));
    if (!hasOpenModal()) { setDeferredBlocked(false); return undefined; }
    setDeferredBlocked(true);
    let checkTimer = null;
    const sync = () => {
      if (!hasOpenModal()) {
        // Brief delay lets top-layer close transition finish cleanly before toast glides in.
        checkTimer = setTimeout(() => setDeferredBlocked(hasOpenModal()), 120);
      }
    };
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open', 'data-closing'] });
    return () => {
      mo.disconnect();
      if (checkTimer) clearTimeout(checkTimer);
    };
  }, [toast]);

  const effectiveToast = deferredBlocked ? null : toast;
  if (effectiveToast) lastToastRef.current = effectiveToast;

  const { mounted, phase } = usePresence(Boolean(effectiveToast), 180);
  const [paused, setPaused] = useState(false);
  const [livePolite, setLivePolite] = useState('');
  const [liveAssertive, setLiveAssertive] = useState('');
  const remainingRef = useRef(durationMs);
  const startTsRef = useRef(0);
  const timerRef = useRef(null);

  const cur = effectiveToast || lastToastRef.current;

  // Announce via ariaNotify() where supported, otherwise persistent ARIA live region.
  useEffect(() => {
    if (!effectiveToast) return;
    if (typeof document !== 'undefined' && typeof document.ariaNotify === 'function') {
      try {
        document.ariaNotify(effectiveToast.msg, { priority: effectiveToast.type === 'err' ? 'high' : 'normal' });
        return;
      } catch {}
    }
    if (effectiveToast.type === 'err') {
      setLiveAssertive('');
      requestAnimationFrame(() => setLiveAssertive(effectiveToast.msg));
    } else {
      setLivePolite('');
      requestAnimationFrame(() => setLivePolite(effectiveToast.msg));
    }
  }, [effectiveToast]);

  useEffect(() => {
    if (!effectiveToast) {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      return undefined;
    }
    remainingRef.current = durationMs;
    const isPaused = hoveredRef.current || focusedRef.current;
    setPaused(isPaused);
    if (!isPaused) {
      startTsRef.current = Date.now();
      timerRef.current = setTimeout(() => onDismiss?.(effectiveToast.id), durationMs);
    }
    return () => {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    };
  }, [effectiveToast, durationMs, onDismiss]);

  useEffect(() => {
    if (!effectiveToast) return undefined;
    if (paused) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
        remainingRef.current = Math.max(400, remainingRef.current - (Date.now() - startTsRef.current));
      }
      return undefined;
    }
    if (!timerRef.current) {
      startTsRef.current = Date.now();
      timerRef.current = setTimeout(() => onDismiss?.(effectiveToast.id), remainingRef.current);
    }
    return undefined;
  }, [paused, effectiveToast, onDismiss]);

  const handleManualDismiss = () => {
    const restore = toastElRef.current?.contains(document.activeElement) ? prevFocusRef.current : null;
    onDismiss?.(cur?.id);
    if (restore && typeof restore.focus === 'function' && restore.isConnected) {
      requestAnimationFrame(() => restore.focus());
    }
  };

  return (
    <>
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">{livePolite}</div>
      <div className="visually-hidden" role="alert" aria-live="assertive" aria-atomic="true">{liveAssertive}</div>
      <div
        role="region"
        aria-label={tr ? 'Bildirimler' : 'Notifications'}
        className="vd-toast-region"
      >
        {mounted && cur && (
          <div
            ref={toastElRef}
            key={cur.id}
            data-state={phase === 'open' ? 'open' : phase === 'exit' ? 'closing' : 'entering'}
            onMouseEnter={() => { hoveredRef.current = true; setPaused(true); }}
            onMouseLeave={() => { hoveredRef.current = false; if (!focusedRef.current) setPaused(false); }}
            onFocus={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget) && e.relatedTarget instanceof HTMLElement) {
                prevFocusRef.current = e.relatedTarget;
              }
              focusedRef.current = true;
              setPaused(true);
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) {
                focusedRef.current = false;
                if (!hoveredRef.current) setPaused(false);
              }
            }}
            className={`vd-toast vd-toast-swap ${cur.type === 'err' ? 'vd-bad' : 'vd-ok'}`}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
              <span className="flex items-center gap-2 font-medium min-w-0">
                {cur.type === 'err'
                  ? <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
                  : <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />}
                <span className="break-words">{cur.msg}</span>
              </span>
              <button
                type="button"
                onClick={handleManualDismiss}
                aria-label={tr ? 'Kapat' : 'Dismiss'}
                className="vd-toast-close shrink-0"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <div
              key={`bar-${cur.id}`}
              aria-hidden="true"
              className={`vd-toast-progress ${paused ? 'is-paused' : ''}`}
              style={{ '--vd-toast-dur': `${durationMs}ms` }}
            />
          </div>
        )}
      </div>
    </>
  );
}

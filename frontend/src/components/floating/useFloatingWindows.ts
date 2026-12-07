import { useCallback, useRef, useState } from 'react';
import type { FloatingModuleId } from './floating-modules';

export const MAX_FLOATING_WINDOWS = 3;

export interface FloatingWindowState {
  id: FloatingModuleId;
  minimized: boolean;
  expanded: boolean;
  x: number;
  y: number;
  zOrder: number;
}

function clampPosition(x: number, y: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(16, window.innerWidth - 180);
  const maxY = Math.max(16, window.innerHeight - 64);
  return {
    x: Math.min(Math.max(8, x), maxX),
    y: Math.min(Math.max(8, y), maxY),
  };
}

function computeInitialPosition(existingCount: number): {
  x: number;
  y: number;
} {
  const offset = existingCount * 28;
  if (typeof window === 'undefined') {
    return { x: 80 + offset, y: 80 + offset };
  }
  const preferredX = Math.max(24, window.innerWidth - 650 - offset);
  const preferredY = 76 + offset;
  return clampPosition(preferredX, preferredY);
}

export function useFloatingWindows() {
  const [windows, setWindows] = useState<FloatingWindowState[]>([]);
  const zCounterRef = useRef(1);

  const openWindow = useCallback((id: FloatingModuleId) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) => {
      const existing = prev.find((w) => w.id === id);
      if (existing) {
        return prev.map((w) =>
          w.id === id ? { ...w, minimized: false, zOrder: nextZ } : w,
        );
      }

      const nextList = [...prev];
      if (nextList.length >= MAX_FLOATING_WINDOWS) {
        // Evict the oldest window (lowest zOrder, prioritizing minimized ones)
        let evictIndex = 0;
        for (let i = 1; i < nextList.length; i++) {
          const candidate = nextList[i];
          const current = nextList[evictIndex];
          if (
            (candidate.minimized && !current.minimized) ||
            (candidate.minimized === current.minimized &&
              candidate.zOrder < current.zOrder)
          ) {
            evictIndex = i;
          }
        }
        nextList.splice(evictIndex, 1);
      }

      const pos = computeInitialPosition(nextList.length);
      return [
        ...nextList,
        {
          id,
          minimized: false,
          expanded: false,
          x: pos.x,
          y: pos.y,
          zOrder: nextZ,
        },
      ];
    });
  }, []);

  const closeWindow = useCallback((id: FloatingModuleId) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const minimizeWindow = useCallback((id: FloatingModuleId) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, minimized: true } : w)),
    );
  }, []);

  const restoreWindow = useCallback((id: FloatingModuleId) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, minimized: false, zOrder: nextZ } : w,
      ),
    );
  }, []);

  const toggleExpandWindow = useCallback((id: FloatingModuleId) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id
          ? { ...w, expanded: !w.expanded, minimized: false, zOrder: nextZ }
          : w,
      ),
    );
  }, []);

  const focusWindow = useCallback((id: FloatingModuleId) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, zOrder: nextZ } : w)),
    );
  }, []);

  const moveWindow = useCallback((id: FloatingModuleId, x: number, y: number) => {
    const clamped = clampPosition(x, y);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, x: clamped.x, y: clamped.y } : w,
      ),
    );
  }, []);

  const closeAll = useCallback(() => {
    setWindows([]);
  }, []);

  return {
    windows,
    openWindow,
    closeWindow,
    minimizeWindow,
    restoreWindow,
    toggleExpandWindow,
    focusWindow,
    moveWindow,
    closeAll,
  };
}

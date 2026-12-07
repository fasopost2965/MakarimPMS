import { useEffect, useState } from 'react';
import { Clock, Moon, Sun, Sunset } from 'lucide-react';

function getCurrentShift(hour: number) {
  if (hour >= 7 && hour < 15) {
    return {
      label: 'Quart Matin',
      range: '07h–15h',
      icon: Sun,
      tone: 'text-[#8C6825] bg-[#F7EFE0] border-[#E6D2A8]',
    };
  }
  if (hour >= 15 && hour < 23) {
    return {
      label: 'Quart Soir',
      range: '15h–23h',
      icon: Sunset,
      tone: 'text-[#1E2D6B] bg-[#EAEFF9] border-[#C9D4F0]',
    };
  }
  return {
    label: 'Quart Nuit',
    range: '23h–07h',
    icon: Moon,
    tone: 'text-[#312E81] bg-[#EEF2FF] border-[#C7D2FE]',
  };
}

// Horloge temps réel + indicateur de quart hôtelier (3x8) dans la topbar.
// Complète AttendanceWidget (pointage individuel ADR-007) en gardant l'heure
// et le quart en cours visibles en permanence pour toute la réception.
export function TopbarClockShift() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const shift = getCurrentShift(now.getHours());
  const ShiftIcon = shift.icon;

  return (
    <div
      className="hidden items-center gap-2 rounded-full border border-[#E6E0D4] bg-white/90 px-3 py-1 shadow-2xs md:flex"
      title={`${shift.label} (${shift.range}) — Heure locale`}
    >
      <span className="flex items-center gap-1.5 font-mono text-[13px] font-semibold tracking-tight text-[#1E2D6B] tabular-nums">
        <Clock className="size-3.5 text-[#C29B59]" aria-hidden="true" />
        {timeStr}
      </span>
      <span className="h-3.5 w-px bg-[#E6E0D4]" aria-hidden="true" />
      <span
        className={`hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold xl:inline-flex ${shift.tone}`}
      >
        <ShiftIcon className="size-3" aria-hidden="true" />
        {shift.label}
      </span>
    </div>
  );
}

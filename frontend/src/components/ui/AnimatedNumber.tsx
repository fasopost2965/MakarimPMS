import { useEffect } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import { cn } from '@/lib/utils';

export interface AnimatedNumberProps {
  /** Valeur numérique cible à afficher / animer. */
  value: number;
  /** Préfixe optionnel (ex. "+"). */
  prefix?: string;
  /** Suffixe optionnel (ex. "%"). */
  suffix?: string;
  /** Nombre de décimales affichées (0 par défaut). */
  decimals?: number;
  /** Durée de la transition en secondes (0.55 par défaut). */
  duration?: number;
  className?: string;
}

const isJsdomEnvironment =
  typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

function formatNumber(
  latest: number,
  decimals: number,
  prefix: string,
  suffix: string,
): string {
  const formatted =
    decimals > 0 ? latest.toFixed(decimals) : String(Math.round(latest));
  return `${prefix}${formatted}${suffix}`;
}

export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 0.55,
  className,
}: AnimatedNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const shouldAnimate = !prefersReducedMotion && !isJsdomEnvironment;

  const motionValue = useMotionValue(shouldAnimate ? 0 : safeValue);
  const display = useTransform(motionValue, (latest) =>
    formatNumber(latest, decimals, prefix, suffix),
  );

  useEffect(() => {
    if (!shouldAnimate) {
      motionValue.set(safeValue);
      return;
    }

    const controls = animate(motionValue, safeValue, {
      duration,
      ease: [0.22, 1, 0.36, 1],
    });
    return () => controls.stop();
  }, [duration, motionValue, safeValue, shouldAnimate]);

  return (
    <motion.span
      data-slot="animated-number"
      className={cn('tabular-nums', className)}
    >
      {display}
    </motion.span>
  );
}

import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap tabular-nums transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:stroke-[1.75] [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover active:bg-primary-hover',
        outline:
          'border-border bg-background text-foreground shadow-[var(--shadow-border)] hover:bg-muted hover:text-foreground hover:shadow-[var(--shadow-border-hover)] aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-input/30 dark:hover:bg-input/50',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
        ghost:
          'text-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50',
        destructive:
          'bg-destructive text-white shadow-xs hover:bg-destructive/90 active:bg-destructive/85 focus-visible:border-destructive focus-visible:ring-destructive/30',
      },
      size: {
        default:
          'h-8 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 has-[>svg:first-child:not(:last-child)]:pl-2.5 has-[>svg:last-child:not(:first-child)]:pr-2.5',
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 has-[>svg:first-child:not(:last-child)]:pl-2 has-[>svg:last-child:not(:first-child)]:pr-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3 has-[>svg:first-child:not(:last-child)]:pl-3 has-[>svg:last-child:not(:first-child)]:pr-3',
        icon: 'size-8',
        'icon-xs':
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        'icon-sm':
          'size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg',
        'icon-lg': 'size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

const tapScale = 'active:not-disabled:not-aria-[haspopup]:scale-[0.96]';

const disabledReasonTooltipClasses =
  'after:pointer-events-none after:absolute after:bottom-full after:left-1/2 after:z-50 after:mb-1.5 after:w-max after:max-w-xs after:-translate-x-1/2 after:rounded-md after:border after:border-[#C29B59]/40 after:bg-[#141C2F] after:px-2.5 after:py-1 after:text-center after:text-[11px] after:leading-snug after:font-medium after:whitespace-normal after:text-[#FAF8F4] after:opacity-0 after:shadow-md after:transition-opacity after:duration-150 after:content-[attr(data-disabled-reason)] hover:after:opacity-100 focus-visible:after:opacity-100';

export type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    static?: boolean;
    /** Raison explicite affichée lorsque le bouton est désactivé (infobulle CSS + title + aria-description). */
    disabledReason?: string;
  };

function Button({
  className,
  variant = 'default',
  size = 'default',
  static: isStatic = false,
  disabledReason,
  title,
  ...props
}: ButtonProps) {
  const showDisabledReason = Boolean(props.disabled && disabledReason);

  return (
    <ButtonPrimitive
      data-slot="button"
      data-disabled-reason={showDisabledReason ? disabledReason : undefined}
      title={showDisabledReason ? disabledReason : title}
      aria-description={showDisabledReason ? disabledReason : undefined}
      className={cn(
        buttonVariants({ variant, size }),
        !isStatic && tapScale,
        showDisabledReason && disabledReasonTooltipClasses,
        className,
      )}
      {...props}
    />
  );
}

export { Button, buttonVariants };

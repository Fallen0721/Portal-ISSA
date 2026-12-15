import { clsx } from "clsx";

interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  /** Sobre la barra superior oscura. */
  onDark?: boolean;
}

export const SegmentedControl = <T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  onDark = false,
}: SegmentedControlProps<T>) => (
  <div
    role="radiogroup"
    aria-label={ariaLabel}
    className={clsx(
      "inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded p-0.5 no-scrollbar",
      onDark ? "bg-white/10" : "bg-slate-100 ring-1 ring-inset ring-slate-200",
    )}
  >
    {options.map((option) => {
      const checked = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={checked}
          onClick={() => onChange(option.value)}
          className={clsx(
            "inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-[3px] px-2.5 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2",
            onDark ? "focus-visible:ring-white/60" : "focus-visible:ring-primary-500",
            checked
              ? onDark
                ? "bg-white text-slate-900"
                : "bg-white text-slate-900 ring-1 ring-slate-300"
              : onDark
                ? "text-white/70 hover:text-white"
                : "text-slate-600 hover:text-slate-900",
          )}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

import { forwardRef } from "react";
import { Link } from "react-router-dom";

/* ---------- helper ---------- */

export function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

/* ---------- Icon ---------- */

export function Icon({ name, className = "", filled = false, weight }) {
  const style = {};
  if (filled || weight) {
    const settings = [];
    if (filled) settings.push("'FILL' 1");
    if (weight) settings.push(`'wght' ${weight}`);
    style.fontVariationSettings = settings.join(", ");
  }
  return (
    <span className={cx("material-symbols-outlined", className)} style={style} aria-hidden="true">
      {name}
    </span>
  );
}

/* ---------- Button ---------- */

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 font-bold rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed select-none";

const BUTTON_SIZES = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-6 py-3 text-[13px] uppercase tracking-[0.12em]",
};

const BUTTON_VARIANTS = {
  primary:
    "bg-uganda-yellow text-uganda-black hover:bg-uganda-yellow-dark",
  secondary:
    "bg-uganda-red text-white hover:bg-uganda-red-dark",
  success:
    "bg-emerald-600 text-white hover:bg-emerald-700",
  outlined:
    "border border-slate-300 text-slate-900 hover:border-slate-900 hover:bg-slate-100",
  outlinedDark:
    "border border-white/30 text-white hover:border-uganda-yellow hover:bg-uganda-yellow/10",
  danger:
    "text-uganda-red hover:bg-uganda-red/10",
  text:
    "text-slate-700 hover:bg-slate-100",
};

export const Button = forwardRef(function Button(
  { variant = "primary", size = "md", className = "", to, type = "button", children, ...rest },
  ref
) {
  const cls = cx(BUTTON_BASE, BUTTON_SIZES[size] ?? BUTTON_SIZES.md, BUTTON_VARIANTS[variant] ?? BUTTON_VARIANTS.primary, className);
  if (to) {
    return (
      <Link ref={ref} to={to} className={cls} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <button ref={ref} type={type} className={cls} {...rest}>
      {children}
    </button>
  );
});

/* ---------- Input / Textarea / Select ---------- */

const FIELD_BASE =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-uganda-yellow focus:outline-none focus:ring-2 focus:ring-uganda-yellow/30 disabled:bg-slate-100 disabled:text-slate-500";

export function Field({ label, hint, error, required, children, className = "" }) {
  return (
    <label className={cx("flex flex-col gap-1.5", className)}>
      {label && (
        <span className="text-xs font-semibold text-slate-700">
          {label}
          {required && <span className="text-uganda-red ml-0.5">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="text-xs text-slate-500">{hint}</span>}
      {error && <span className="text-xs text-uganda-red">{error}</span>}
    </label>
  );
}

export const Input = forwardRef(function Input({ className = "", ...rest }, ref) {
  return <input ref={ref} className={cx(FIELD_BASE, className)} {...rest} />;
});

export const Textarea = forwardRef(function Textarea({ className = "", rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx(FIELD_BASE, className)} {...rest} />;
});

export const Select = forwardRef(function Select({ className = "", children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx(FIELD_BASE, "appearance-none pr-8 bg-white", className)} {...rest}>
      {children}
    </select>
  );
});

/* ---------- Card ---------- */

export function Card({ className = "", children, ...rest }) {
  return (
    <div className={cx("bg-white rounded-lg border border-slate-200", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardBody({ className = "", children, ...rest }) {
  return <div className={cx("p-5 md:p-6", className)} {...rest}>{children}</div>;
}

/* ---------- Alert ---------- */

const ALERT_VARIANTS = {
  info:    "bg-sky-50 border-sky-200 text-sky-900",
  success: "bg-emerald-50 border-emerald-200 text-emerald-900",
  warning: "bg-amber-50 border-amber-200 text-amber-900",
  error:   "bg-red-50 border-red-200 text-red-900",
};

const ALERT_ICONS = {
  info: "info",
  success: "check_circle",
  warning: "warning",
  error: "error",
};

export function Alert({ severity = "info", className = "", children }) {
  return (
    <div
      role="alert"
      className={cx(
        "flex items-start gap-3 rounded-md border px-4 py-3 text-sm",
        ALERT_VARIANTS[severity] ?? ALERT_VARIANTS.info,
        className
      )}
    >
      <Icon name={ALERT_ICONS[severity] ?? "info"} className="text-[20px] mt-0.5 shrink-0" filled />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

/* ---------- Chip ---------- */

const CHIP_VARIANTS = {
  default: "bg-slate-100 text-slate-700 border-slate-200",
  primary: "bg-uganda-yellow/20 text-[#7a5a00] border-uganda-yellow/40",
  secondary: "bg-uganda-red/15 text-uganda-red border-uganda-red/30",
  success: "bg-emerald-100 text-emerald-800 border-emerald-200",
  warning: "bg-amber-100 text-amber-800 border-amber-200",
  error: "bg-red-100 text-red-800 border-red-200",
  outlined: "bg-white text-slate-700 border-slate-300",
};

export function Chip({ variant = "default", className = "", children }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold",
        CHIP_VARIANTS[variant] ?? CHIP_VARIANTS.default,
        className
      )}
    >
      {children}
    </span>
  );
}

/* ---------- Spinner ---------- */

export function Spinner({ size = 24, className = "" }) {
  return (
    <span
      role="status"
      aria-label="loading"
      className={cx("inline-block rounded-full border-4 border-slate-200 border-t-uganda-yellow animate-spin", className)}
      style={{ width: size, height: size }}
    />
  );
}

/* ---------- Pagination ---------- */

export function Pagination({ count, page, onChange, disabled }) {
  if (count <= 1) return null;
  const pages = [];
  for (let i = 1; i <= count; i++) {
    if (i === 1 || i === count || (i >= page - 1 && i <= page + 1)) pages.push(i);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  return (
    <nav className="flex items-center gap-1" aria-label="pagination">
      <button
        type="button"
        disabled={disabled || page === 1}
        onClick={() => onChange(Math.max(1, page - 1))}
        className="p-2 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent"
        aria-label="previous page"
      >
        <Icon name="chevron_left" />
      </button>
      {pages.map((p, idx) =>
        p === "…" ? (
          <span key={`gap-${idx}`} className="px-2 text-slate-400">…</span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            disabled={disabled}
            className={cx(
              "min-w-9 h-9 px-2 rounded-md text-sm font-medium transition-colors",
              p === page ? "bg-uganda-yellow text-uganda-black" : "text-slate-700 hover:bg-slate-100"
            )}
          >
            {p}
          </button>
        )
      )}
      <button
        type="button"
        disabled={disabled || page === count}
        onClick={() => onChange(Math.min(count, page + 1))}
        className="p-2 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent"
        aria-label="next page"
      >
        <Icon name="chevron_right" />
      </button>
    </nav>
  );
}

/* ---------- Section header ---------- */

export function SectionHeader({ eyebrow, title, subtitle, icon, className = "" }) {
  return (
    <div className={cx("mb-5 md:mb-7", className)}>
      <div className="flex items-center gap-3 mb-2">
        <span className="block w-7 h-0.5 bg-uganda-yellow" />
        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.22em] uppercase text-slate-500">
          {icon && <Icon name={icon} className="text-[16px]" />}
          {eyebrow}
        </span>
      </div>
      <h2 className="font-headline text-2xl md:text-[1.6rem] font-extrabold tracking-tight mb-1 max-w-3xl">
        {title}
      </h2>
      {subtitle && (
        <p className="text-slate-600 max-w-2xl leading-relaxed text-sm md:text-base">
          {subtitle}
        </p>
      )}
    </div>
  );
}

/* ---------- Panel ---------- */

export function Panel({ className = "", children }) {
  return (
    <div className={cx("bg-[#ECEFF2] rounded-2xl p-6 md:p-10", className)}>
      {children}
    </div>
  );
}

/* ---------- Container ---------- */

const CONTAINER_SIZES = {
  sm: "max-w-2xl",
  md: "max-w-3xl",
  lg: "max-w-6xl",
  xl: "max-w-7xl",
};

export function Container({ size = "lg", className = "", children }) {
  return (
    <div className={cx("mx-auto px-4 sm:px-6 w-full", CONTAINER_SIZES[size] ?? CONTAINER_SIZES.lg, className)}>
      {children}
    </div>
  );
}

import type { ReactNode } from "react";

export function formatMoney(value: number) {
  return '$' + Math.round(value).toLocaleString();
}

export function WidgetBox({
  icon,
  title,
  children,
  actionRight,
  className,
}: {
  icon: string;
  title: string;
  children: ReactNode;
  actionRight?: ReactNode;
  className?: string;
}) {
  return (
    <section className={['panel-card overflow-hidden flex flex-col', className ?? ''].join(' ')}>
      <div className="panel-header flex items-center justify-between gap-2 px-4 py-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-[10px] border-2 border-white/30 bg-white/90 text-[15px] shadow-md" aria-hidden>
            {icon}
          </span>
          <span className="truncate font-black text-white" style={{ fontSize: '15px', textShadow: '1px 1px 0 rgba(0,0,0,0.2)' }}>{title}</span>
        </div>
        <div>{actionRight}</div>
      </div>
      <div className="p-3 flex-1 min-h-0 flex flex-col">{children}</div>
    </section>
  );
}

export function KpiCard({
  icon,
  label,
  value,
  accent,
  hint,
  className,
}: {
  icon: string;
  label: string;
  value: string;
  accent: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={['stat-card h-full flex flex-col', className ?? ''].join(' ')}>
      <div className="flex items-start justify-between gap-3 flex-1">
        <div className="flex flex-col justify-between h-full w-full">
          <div>
            <div className="uppercase text-slate-500 font-semibold" style={{ fontSize: '10px', letterSpacing: '0.1em' }}>{label}</div>
            <div className="mt-2 text-2xl font-black" style={{ color: accent }}>{value}</div>
          </div>
          {hint ? <div className="mt-2 text-slate-500" style={{ fontSize: '11px', lineHeight: '1.45', fontWeight: 400 }}>{hint}</div> : null}
        </div>
        <div className="stat-icon-ring shrink-0 self-start" style={{ color: accent }}>{icon}</div>
      </div>
    </div>
  );
}

export function MiniSlider({
  icon,
  label,
  color,
  value,
  min,
  max,
  onChange,
  unit,
  hint,
  step = 1,
}: {
  icon: string;
  label: string;
  color: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  unit?: string;
  hint?: string;
  step?: number;
}) {
  const safeRange = Math.max(1, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / safeRange) * 100));

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {icon ? <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white text-sm shadow-sm" aria-hidden>{icon}</span> : null}
        <span style={{ fontSize: '11px', fontWeight: 600 }} className="text-slate-800">{label}</span>
        <span className="ml-auto rounded-lg bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-bold" style={{ color }}>
          {unit === '%' ? `${Math.round(value)}%` : `$${Math.round(value)}`}
        </span>
      </div>
      <div className="relative h-6 overflow-hidden rounded-full border border-[#8D6E63]" style={{ backgroundColor: '#F5EFE7' }}>
        <div
          className="h-full rounded-l-full"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(180deg, ${color} 0%, ${color}DD 100%)`,
            boxShadow: `inset 0 -2px 0 rgba(0,0,0,0.15), inset 0 2px 0 rgba(255,255,255,0.35)`,
          }}
        />
        <div
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-[6px] border-2 bg-white shadow"
          style={{
            left: `${pct}%`,
            width: '18px',
            height: '18px',
            borderColor: color,
            boxShadow: `0 2px 0 rgba(0,0,0,0.18), 0 0 0 1px rgba(255,255,255,0.6) inset`,
          }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      {hint ? <div style={{ fontSize: '10px', lineHeight: '1.45', fontWeight: 400 }} className="text-slate-500">{hint}</div> : null}
    </div>
  );
}

export function PresetButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-[10px] border-2 border-[rgba(0,0,0,0.1)] bg-gradient-to-b from-white to-[#F5F5F5] px-3 py-1 text-[10px] font-bold text-[#4A3728] hover:bg-[#FFF3E0] transition-colors"
    >
      {label}
    </button>
  );
}

export function ProgressBar({
  value,
  color,
  background = "#F5EFE7",
}: {
  value: number;
  color: string;
  background?: string;
}) {
  const safe = Math.max(0, Math.min(100, value));
  return (
    <div
      className="h-3 w-full overflow-hidden rounded-full"
      style={{ backgroundColor: background, border: '2px solid #8D6E63' }}
    >
      <div
        className="h-full rounded-full transition-all duration-300 relative"
        style={{
          width: `${safe}%`,
          background: `linear-gradient(180deg, ${color} 0%, ${color}CC 100%)`,
          boxShadow: `inset 0 -2px 0 rgba(0,0,0,0.15), inset 0 2px 0 rgba(255,255,255,0.4)`,
        }}
      />
    </div>
  );
}

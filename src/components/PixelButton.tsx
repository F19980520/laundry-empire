import { ButtonHTMLAttributes, ReactNode } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "danger" | "ghost" | "warn";
  size?: "sm" | "md";
  children: ReactNode;
}

export default function PixelButton({
  variant = "primary",
  size = "md",
  children,
  className = "",
  ...rest
}: Props) {
  const variants: Record<string, string> = {
    primary:
      "bg-gradient-to-b from-[#FF8C69] to-[#E8653A] text-white border-[none]",
    danger:
      "bg-gradient-to-b from-[#EF5350] to-[#C62828] text-white border-[none]",
    warn:
      "bg-gradient-to-b from-[#FFD93D] to-[#E8C02D] text-[#4A3728] border-[none]",
    ghost:
      "bg-gradient-to-b from-white to-[#F5F5F5] text-[#4A3728] border-2 border-[rgba(0,0,0,0.1)]",
  };

  const sizing: Record<string, string> = {
    sm: "text-[11px] px-3 py-1.5 rounded-[12px] font-bold",
    md: "text-[13px] px-4 py-2.5 rounded-[14px] font-bold",
  };

  const shadows: Record<string, string> = {
    primary: "shadow-[0_4px_0_#E8653A,0_6px_12px_rgba(255,123,84,0.35)]",
    danger: "shadow-[0_4px_0_#C62828,0_6px_12px_rgba(239,83,80,0.35)]",
    warn: "shadow-[0_4px_0_#E8C02D,0_6px_12px_rgba(255,217,61,0.35)]",
    ghost: "shadow-[0_3px_0_rgba(0,0,0,0.1),0_4px_8px_rgba(0,0,0,0.06)]",
  };

  return (
    <button
      {...rest}
      className={`${sizing[size]} ${variants[variant]} ${shadows[variant]} hover:brightness-105 active:translate-y-[3px] active:scale-[0.97] active:shadow-none transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:active:scale-100 relative overflow-hidden ${className}`}
      style={{ fontFamily: '"ZCOOL KuaiLe", system-ui, sans-serif' }}
    >
      <span className="absolute top-0 left-0 right-0 h-[40%] bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
      <span className="relative">{children}</span>
    </button>
  );
}

interface BrandMarkProps {
  size?: "sm" | "lg";
  className?: string;
}

const sizeClasses = {
  sm: "h-11 w-11 text-base",
  lg: "h-16 w-16 text-2xl"
};

export function BrandMark({ size = "sm", className = "" }: BrandMarkProps) {
  return (
    <div
      role="img"
      aria-label="Faraga Fitness logo"
      className={`flex shrink-0 items-center justify-center rounded-lg bg-emerald-500 font-black text-slate-950 shadow-lg shadow-emerald-950/40 ${sizeClasses[size]} ${className}`}
    >
      FF
    </div>
  );
}

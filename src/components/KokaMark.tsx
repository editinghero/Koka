import { cn } from "@/lib/utils";

export function KokaMark({
  className,
  size = 20,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0 select-none", className)}
    >
      <text
        x="18"
        y="27.5"
        textAnchor="middle"
        fill="currentColor"
        fontSize="27"
        fontWeight="700"
        fontFamily="'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic', system-ui, sans-serif"
      >
        愛
      </text>
    </svg>
  );
}

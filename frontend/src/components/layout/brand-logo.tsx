import React from "react";
import { cn } from "@/lib/utils";

export function BrandLogo({
  light = false,
  compact = false,
  className,
}: {
  light?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand shadow-sm">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M6 4.5C6 3.67157 6.67157 3 7.5 3H14L18 7V19.5C18 20.3284 17.3284 21 16.5 21H7.5C6.67157 21 6 20.3284 6 19.5V4.5Z"
            stroke="white"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M9 12H15" stroke="#FFC93C" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M9 16H13" stroke="white" strokeWidth="2" strokeLinecap="round" />
          <circle cx="15.5" cy="6.5" r="2" fill="#FFC93C" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={cn(
              "font-display text-base font-extrabold tracking-tight",
              light ? "text-white" : "text-navy"
            )}
          >
            CV <span className="text-brand">INTELLIGENCE</span>
          </span>
          <span
            className={cn(
              "text-[10px] font-semibold tracking-[0.14em] uppercase mt-0.5",
              light ? "text-navy-200" : "text-slate-400"
            )}
          >
            Kariyer Analiz SaaS
          </span>
        </div>
      )}
    </div>
  );
}

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative w-full rounded-xl border p-4 text-sm flex gap-3 items-start",
  {
    variants: {
      variant: {
        default: "bg-slate-50 border-slate-200 text-navy",
        info: "bg-brand-light border-brand-soft text-navy",
        success: "bg-emerald-50 border-emerald-200 text-emerald-900",
        warning: "bg-accent-light border-amber-300 text-amber-950",
        danger: "bg-rose-50 border-rose-200 text-rose-900",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h5 className={cn("font-semibold leading-snug mb-0.5", className)} {...props} />;
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <div className={cn("text-xs sm:text-sm opacity-90 leading-relaxed", className)} {...props} />;
}

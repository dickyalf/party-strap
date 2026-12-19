import * as React from "react";
import { cn } from "../../lib/utils";

const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("v2-card rounded-[22px]", className)} {...props} />
));
Card.displayName = "Card";

/** Opaque elevated surface — for anything that floats in front of other
 *  content (a Sheet/Dialog), where the glass Card's translucency would let
 *  page content bleed through underneath. */
const FloatCard = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("v2-float rounded-[22px]", className)} {...props} />
));
FloatCard.displayName = "FloatCard";

type TileTone = "sky" | "mint" | "lemon" | "coral" | "ocean";

/** Solid-tinted KPI tile — the reference's `.cb-tile`. */
const TileCard = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & { tone?: TileTone }>(
  ({ className, tone = "sky", ...props }, ref) => (
    <div ref={ref} className={cn("v2-tile", `v2-tile-${tone}`, className)} {...props} />
  ),
);
TileCard.displayName = "TileCard";

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-col gap-1.5 p-5", className)} {...props} />
));
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(({ className, ...props }, ref) => (
  <h3 ref={ref} className={cn("text-base font-semibold leading-none", className)} {...props} />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => <p ref={ref} className={cn("v2-muted-fg text-sm", className)} {...props} />,
);
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-5 pt-0", className)} {...props} />
));
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex items-center gap-2 p-5 pt-0", className)} {...props} />
));
CardFooter.displayName = "CardFooter";

export { Card, FloatCard, TileCard, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };

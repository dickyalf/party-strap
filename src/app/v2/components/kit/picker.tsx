import { Check, Plus } from "lucide-react";
import { cn } from "../../lib/utils";
import { Thumb } from "./thumb";

/** Grid of selectable item tiles. Wrap in a scroll container yourself if the
 *  list can be long (see `.v2-scroll`). */
export function PickerGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("v2-picker-grid", className)}>{children}</div>;
}

/** One selectable tile: image, name, optional meta line (e.g. stock), and a
 *  corner badge that flips from "+" to a check — springing in — once picked. */
export function PickerTile({
  selected,
  onClick,
  imageUrl,
  name,
  meta,
}: {
  selected: boolean;
  onClick: () => void;
  imageUrl?: string;
  name: string;
  meta?: string;
}) {
  return (
    <button type="button" className="v2-pick v2-ring" aria-pressed={selected} onClick={onClick}>
      <span className="v2-pick-badge" aria-hidden="true">
        {selected ? <Check className="h-3 w-3" strokeWidth={3} /> : <Plus className="h-3 w-3" strokeWidth={3} />}
      </span>
      <Thumb imageUrl={imageUrl} alt={name} size={56} />
      <span className="v2-pick-name">{name}</span>
      {meta && <span className="v2-pick-meta v2-mono">{meta}</span>}
    </button>
  );
}

import { Badge } from "./ui/badge";

type HeaderBadge = { label: string; tone?: "default" | "accent" };

export default function PageHeader({
  title,
  badges,
  description,
  actions,
}: {
  title: string;
  badges?: HeaderBadge[];
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight">{title}</h1>
          {badges?.map((b) => (
            <Badge key={b.label} variant={b.tone === "accent" ? "accent" : "default"}>
              {b.label}
            </Badge>
          ))}
        </div>
        {description && <p className="v2-muted-fg max-w-2xl text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

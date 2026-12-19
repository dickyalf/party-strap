"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";
import { Button } from "../ui/button";
import { Flyout } from "./flyout";
import { downloadCsv, type Cell } from "../../lib/csv";
import { cn } from "../../lib/utils";

export type ExportOption = {
  id: string;
  /** what this export contains — shown as the menu row */
  label: string;
  /** rows it would write (not counting the header); 0 disables it */
  count: number;
  /** file name, without ".csv" */
  file: string;
  /** header row first, then the data rows. Only called when the file is saved. */
  build: () => Cell[][];
};

/** "Ekspor CSV" button. One option saves straight away; several open a small
 *  menu to pick what goes in the file. Rows are built from what the page is
 *  showing right now (its filters included), at the moment of the click. */
export function ExportCsvButton({ options, label = "Ekspor CSV", className }: { options: ExportOption[]; label?: string; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const usable = options.filter((o) => o.count > 0);
  const disabled = usable.length === 0;

  function save(opt: ExportOption) {
    downloadCsv(opt.file, opt.build());
    setMenu(false);
    setDone(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(false), 2200);
  }

  function onClick() {
    if (disabled) return;
    if (options.length === 1) save(options[0]);
    else setMenu((m) => !m);
  }

  const Icon = done ? Check : Download;
  return (
    <>
      <Button
        ref={ref}
        type="button"
        variant="outline"
        size="sm"
        className={cn("v2-export", done && "is-done", className)}
        disabled={disabled}
        onClick={onClick}
        aria-haspopup={options.length > 1 ? "menu" : undefined}
        aria-expanded={options.length > 1 ? menu : undefined}
        title={disabled ? "Belum ada data untuk diekspor" : undefined}
      >
        <Icon key={done ? "ok" : "dl"} className="v2-export-ic" aria-hidden="true" />
        {done ? "Terunduh" : label}
      </Button>
      <span role="status" className="sr-only">
        {done ? "File CSV diunduh" : ""}
      </span>
      {menu && (
        <Flyout anchor={ref} placement="bottom" label="Pilih isi file CSV" onClose={() => setMenu(false)}>
          {options.map((o) => (
            <button key={o.id} type="button" role="menuitem" className="v2-navmenu-item" disabled={o.count === 0} onClick={() => save(o)}>
              {o.label}
              <span className="v2-navmenu-sub v2-mono">{o.count} baris</span>
            </button>
          ))}
        </Flyout>
      )}
    </>
  );
}

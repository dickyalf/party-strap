"use client";

import { useMemo, useState, useTransition } from "react";
import { Select } from "rizzui";
import { ensureRosterMember } from "@/app/actions/member";

const NEW_PREFIX = "__new__:";

export default function NamePicker({
  value,
  onChange,
  names,
  label = "Nama",
}: {
  value: string;
  onChange: (name: string) => void;
  names: string[];
  label?: string;
}) {
  const [query, setQuery] = useState("");
  const [localNames, setLocalNames] = useState(names);
  const [isPending, startTransition] = useTransition();

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q ? localNames.filter((n) => n.toLowerCase().includes(q)) : localNames;
    const opts = base.map((n) => ({ label: n, value: n }));

    const exactMatch = localNames.some((n) => n.toLowerCase() === q);
    if (q && !exactMatch) {
      opts.unshift({ label: `+ Tambah "${query.trim()}" sebagai anggota baru`, value: NEW_PREFIX + query.trim() });
    }
    return opts;
  }, [query, localNames]);

  function handleChange(val: string) {
    if (val.startsWith(NEW_PREFIX)) {
      const name = val.slice(NEW_PREFIX.length);
      startTransition(async () => {
        const created = await ensureRosterMember(name);
        setLocalNames((prev) => (prev.includes(created.name) ? prev : [...prev, created.name].sort()));
        onChange(created.name);
      });
      return;
    }
    onChange(val);
  }

  return (
    <Select
      label={label}
      options={options}
      value={value}
      onChange={(v: any) => handleChange(v)}
      getOptionValue={(o: any) => o.value}
      searchable
      disableDefaultFilter
      onSearchChange={setQuery}
      searchPlaceHolder="Cari atau tambah nama..."
      disabled={isPending}
    />
  );
}

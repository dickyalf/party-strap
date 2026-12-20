"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCw } from "lucide-react";
import { Card } from "./components/ui/card";
import { Button } from "./components/ui/button";
import { Alert } from "./components/kit/states";

/** Catches a server/render failure inside any v2 page, keeping the shell
 *  (navbar/dock) intact and offering a retry instead of the raw Next.js
 *  error screen. */
export default function V2Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card className="mx-auto mt-10 max-w-xl space-y-4 p-6">
      <Alert tone="danger" title="Halaman ini gagal dimuat">
        <p className="v2-muted-fg mt-0.5">
          Kemungkinan koneksi atau server lagi bermasalah. Data yang sudah tercatat tidak hilang — coba muat ulang.
          {error.digest ? ` (kode ${error.digest})` : ""}
        </p>
      </Alert>
      <div className="flex flex-wrap gap-2">
        <Button onClick={reset}>
          <RotateCw className="h-4 w-4" /> Coba lagi
        </Button>
        <Button asChild variant="outline">
          <Link href="/v2">Ke Beranda</Link>
        </Button>
      </div>
    </Card>
  );
}

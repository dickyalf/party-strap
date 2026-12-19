"use client";

import { signOut } from "next-auth/react";
import { Button } from "rizzui";

export default function SignOutButton() {
  return (
    <Button variant="outline" className="w-full" onClick={() => signOut({ callbackUrl: "/login" })}>
      Keluar
    </Button>
  );
}

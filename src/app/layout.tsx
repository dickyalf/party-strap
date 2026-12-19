import type { Metadata } from "next";
import { inter, lexendDeca } from "@/app/fonts";
import cn from "@/utils/class-names";
import NextProgress from "@/components/next-progress";
import SessionProvider from "@/app/shared/session-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: "Party Strap",
  description: "Party Strap tracker",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html suppressHydrationWarning>
      <body
        // to prevent any warning that is caused by third party extensions like Grammarly
        suppressHydrationWarning
        className={cn(inter.variable, lexendDeca.variable, "font-inter")}
      >
        <SessionProvider>
          <NextProgress />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}

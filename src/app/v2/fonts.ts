import { Fira_Code, Fira_Sans, Urbanist } from "next/font/google";

// Body/labels — clean humanist sans, easy to scan in dense forms/tables.
export const firaSans = Fira_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-fira-sans",
});

// Headings + every numeric value (quantities, stock counts, rupiah amounts)
// — monospace figures line up in tables and read unambiguously at a glance.
export const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fira-code",
});

// UI typeface for the glass/dock design language (matches the Corbel
// reference 1:1) — used for everything except tabular figures.
export const urbanist = Urbanist({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-urbanist",
});

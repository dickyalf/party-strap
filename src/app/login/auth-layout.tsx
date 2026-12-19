import { firaSans, firaCode, urbanist } from "@/app/v2/fonts";
import V2ThemeProvider from "@/app/v2/components/theme-provider";
import MeshBackground from "@/app/v2/components/mesh-background";
import AuthShell from "./auth-shell";

import "@/app/v2/v2.css";

/** Same glass / mesh look as the app itself (v2), so the screens people see
 *  before they're in already match what's behind the door. Theme + palette
 *  are the ones last picked inside the app (both live in localStorage). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <V2ThemeProvider>
      <div className={`v2-root v2-bg ${firaSans.variable} ${firaCode.variable} ${urbanist.variable} min-h-screen`}>
        <MeshBackground />
        <AuthShell>{children}</AuthShell>
      </div>
    </V2ThemeProvider>
  );
}

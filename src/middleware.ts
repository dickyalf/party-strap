export { default } from "next-auth/middleware";

export const config = {
  matcher: [
    /*
     * Protect everything except:
     * - /login (auth page)
     * - /api/auth/* (next-auth endpoints)
     * - /api/bot/* (bot-boa routes — authenticated with their own shared
     *   secret in src/lib/bot-auth.ts, not a NextAuth session)
     * - /uploads/* (admin-uploaded images, src/app/actions/upload.ts —
     *   plain static files, not an app page; without this exclusion the
     *   auth check redirects every image request to /api/auth/signin
     *   instead of serving it, so <img>/next/image just 404s)
     * - static assets and Next internals
     */
    "/((?!login|api/auth|api/bot|uploads|_next/static|_next/image|favicon.ico).*)",
  ],
};

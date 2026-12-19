import type { AuthOptions } from "next-auth";
import DiscordProvider from "next-auth/providers/discord";
import { dbConnect } from "@/lib/mongodb";
import { Member } from "@/models/Member";
import { isBoaOnlyFor, type AccessBlock, type MemberRole } from "@/lib/constants";
import { pickRosterMatch } from "@/lib/member-names";

// Discord IDs listed here are auto-promoted to "admin" on every login, so
// there's always at least one account that can approve everyone else.
const INITIAL_ADMIN_IDS = (process.env.INITIAL_ADMIN_DISCORD_IDS || "")
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);

export const authOptions: AuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID as string,
      clientSecret: process.env.DISCORD_CLIENT_SECRET as string,
      issuer: "https://discord.com",
    }),
  ],
  callbacks: {
    // Anyone with a Discord account can sign in — access to the app itself
    // is gated separately by the "role" an admin assigns afterwards.
    async signIn({ user }) {
      if (!user?.id) return false;

      await dbConnect();
      const isBootstrapAdmin = INITIAL_ADMIN_IDS.includes(user.id);

      const existing = await Member.findOne({ discordId: user.id });
      if (!existing) {
        const role = isBootstrapAdmin ? "admin" : "pending";

        // A crew member may already be on the roster by name (added through
        // "+ Tambah anggota baru" before they ever logged in). Attach this
        // Discord account to that entry instead of creating a second "Eric":
        // two docs with one name break every by-name lookup (anak-drug flag,
        // vest history, registry). Only the link and profile are taken over —
        // the role is reset and the access flags cleared, because a Discord
        // display name is whatever the user typed, so matching it must never
        // hand out access; an admin still approves the account as usual.
        // Kept as-is: the roster spelling of the name, drug flag, vest stock.
        const roster = await Member.find({ discordId: { $in: [null, ""] } }, "name createdAt").lean<
          { _id: unknown; name: string; createdAt?: Date }[]
        >();
        const match = pickRosterMatch(roster, user.name ?? "");
        const adopted = match
          ? await Member.findOneAndUpdate(
              // still unclaimed? (two first logins at once can't both win it)
              { _id: match._id, discordId: { $in: [null, ""] } },
              { $set: { discordId: user.id, username: user.name, avatar: user.image, role, isBoaOnly: false, isBrangkas: false } },
            )
          : null;

        if (!adopted) {
          await Member.create({
            name: user.name,
            discordId: user.id,
            username: user.name,
            avatar: user.image,
            role,
          });
        }
      } else {
        existing.username = user.name;
        existing.avatar = user.image;
        if (isBootstrapAdmin && existing.role !== "admin") {
          existing.role = "admin";
        }
        await existing.save();
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        // Discord's own username/display name — kept separately from the
        // claim name below, e.g. for the "@username" shown in the profile menu.
        token.username = user.name;
      }
      if (token.id) {
        await dbConnect();
        const member = await Member.findOne({ discordId: token.id }).lean<{
          role: MemberRole;
          name?: string;
          avatar?: string;
          isBrangkas?: boolean;
          isBoaOnly?: boolean;
          accessStatus?: AccessBlock;
        }>();
        // A switched-off account keeps its stored role but is treated as
        // "pending" from here on, so every role check in the app (pages and
        // server actions alike) shuts it out without knowing about this
        // flag. A login whose Member row is gone (an admin deleted the
        // account while the session cookie was still alive) is told apart
        // from a plain pending one so /pending can say so.
        const blocked = member?.accessStatus === "disabled" || member?.accessStatus === "rejected";
        token.accessStatus = member ? (blocked ? member.accessStatus : null) : "removed";
        token.role = blocked ? "pending" : (member?.role ?? "pending");
        token.isBrangkas = blocked ? false : (member?.isBrangkas ?? false);
        token.isBoaOnly = blocked ? false : isBoaOnlyFor(member?.role, member?.isBoaOnly);
        // token.name (and so session.user.name) must be the canonical claim
        // name from Member, not Discord's own username — it's what everyone
        // types into "Nama" everywhere in the app, and what "Diurus Oleh"
        // gets attributed to.
        if (member?.name) {
          token.name = member.name;
        }
        // Same for the picture: the Member row holds the latest Discord
        // avatar (refreshed on each login), the cookie only the one from
        // when the session started.
        if (member?.avatar) {
          token.picture = member.avatar;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).username = token.username;
        (session.user as any).role = token.role;
        (session.user as any).isBrangkas = token.isBrangkas;
        (session.user as any).isBoaOnly = token.isBoaOnly;
        (session.user as any).accessStatus = token.accessStatus ?? null;
      }
      return session;
    },
  },
};

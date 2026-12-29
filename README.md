# Closer

A browser-based couples game for long-distance partners. Serve the repository over HTTP to run it; opening the HTML directly may prevent browser storage and API requests from working.

## Set up partner syncing

1. Create a Supabase project and enable **Anonymous Sign-Ins** under Authentication providers.
2. Run [`supabase-schema.sql`](supabase-schema.sql) in the Supabase SQL Editor. It creates invite-code couple spaces, members, custom trivia questions, and row-level security policies. Trivia answers are only readable by the person who wrote them.
3. Open the app on each device and enter the project URL and public anon/publishable key on the setup screen. The settings are stored in that browser. Never enter a service-role key.
4. One partner creates a space and shares the 12-character invite code; the other joins with the code and their name. Both names and the custom trivia deck sync between devices. The app polls for updates every four seconds.

Each partner can write questions about themselves and save a private answer. Couples trivia presents the other partner’s questions and keeps their answer hidden so they can reveal it after a guess. The other games are included too: Would You Rather, adults-only flirty Truth or Dare, video-date ideas, daily prompts, and the pass-the-device photo guessing game. Photos stay local to the device and aren’t uploaded. Some game rounds and progress are still local-only; cross-device game-round state, synced photo rounds, and payments are not implemented yet.

The original personalized keepsake is preserved in [`keepsake.html`](keepsake.html).

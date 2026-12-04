# CLAUDE.md

All project instructions for AI agents are in [AGENTS.md](AGENTS.md), so every tool reads the same file. It is imported here:

@AGENTS.md

The most important rules, repeated in case the import is not followed:

- Never add `Co-Authored-By` or any co-author line to commits. The owner is the only author.
- Never re-run `supabase/schema.sql` on the live database. Add a numbered migration instead.
- No secrets in the repo. The Gemini key is only in the Vercel env var `GEMINI_API_KEY`.
- Update `docs/` (and `docs/changelog.md`) in the same commit as every change.

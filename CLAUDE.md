@AGENTS.md

## Sparkable: privacy and security come first

Sparkable is a social platform for bridging divides, so people have to be able
to trust it with their data. For every change, think through privacy, data
minimization and security before writing code. In the PR, say what the change
collects, sends, stores or makes public, and for how long.

- **Collect the minimum.** Only collect, send or store what the feature needs.
  Prefer totals over per-person data, and working things out in memory over
  storing them. Anything stored gets a set lifetime and is deleted after it.
- **Public records are public for good.** Records written to a person's
  account are public and get copied across the network. Deleting them does
  not remove the copies. Never write negative or sensitive signals as public
  records: disagreement, "not helpful", moderation actions or inferred views.
- **Never store sensitive inferences about a person.** Don't keep per-person
  labels that could reveal political, religious or similar views, even when
  they're inferred from behavior. Under GDPR these are special-category data
  (Article 9).
- **Ask for the narrowest permissions.** Sign-in permissions live in
  `OAUTH_SCOPE` in `src/env/common.ts` and are mirrored in
  `bskyweb/cmd/bskyweb/server.go`. Never request `transition:generic`. When
  you add a call to a new method, a new record type, a new upload type or a
  new service, add exactly that permission and nothing broader.
- **Keep identifiers out of logs and third parties.** Account IDs, handles,
  emails, IP addresses and post content don't belong in logs, error reports or
  analytics. Before adding or changing a third-party service (error reporting,
  analytics, feed partners), check what it receives.
- **Treat outside input as untrusted.** Validate data from the network and
  from users. Never put secrets in code or in the repo. Ask before adding a
  dependency: it's code that runs for every user.
- **Flag legal questions early.** Anything touching consent, sensitive data,
  data shared with partners or the privacy policy needs a note for legal
  review before it ships.

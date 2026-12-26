# Studio team

Visit /team. The shell is public. Data and actions require a same-origin POST and a server-side session. This is a single-owner workspace. Existing Studio demo passwords and guest codes do not grant access.

For first use, select the private enrollment JSON on a trusted device, save the displayed authenticator key securely, scan the QR code in an authenticator app, create a unique password of 14 characters or longer, and enter a fresh six-digit code. Enrollment expires after ten minutes. Future visits use the password and a fresh code. Use Lock studio to revoke a session. Sessions expire after 30 minutes. Keep the enrollment file and backups private. Never commit them. Only the digest of the random enrollment token belongs in source. TEAM_ENROLLMENT_HASH can replace the digest before enrollment.

The team has its own site-level Netlify Blobs store. Trusted deploys on this site share this data. Do not grant untrusted build or preview code access to site resources. Limit Netlify administrator access. Recovery after losing both the authenticator and its backup requires an administrator to rotate enrollment and session state. Changing only the enrollment hash cannot override an enrolled owner.

Assignment dispatch uses text-only API requests. It has no tools, browser, local terminal or direct chat history. Profile instructions are snapshots from enrollment. Providers receive selected role instructions, project and brief only, after confirmation. A second review is a separate editable assignment. No automatic resubmission. Provider keys come from server-side OpenAI and Anthropic SDK settings or Netlify AI Gateway when available. TEAM_OPENAI_MODEL and TEAM_CLAUDE_MODEL override defaults. Credentials present do not guarantee model access. Use provider budgets. A timed-out call may still cost money. Refresh before resubmitting. Stored assignments remain until deleted. Use synthetic or public information only.

Run npm ci and npm test with Node 22.12+ or 24. Provider tests mock transport. Review deployment status and do a private enrollment before using the board. No production cutover is required for a preview.

## Staff briefing

Start a briefing for a snapshot of current assignments. Unchanged updates use random short cues during the current signed-in page session. Decision prompts pause playback. A saved choice stays on its assignment and is included in manual handoffs. It cannot run a command. For reliable choices, use a separate "Approval: question" line or "Decision: question" followed by "Options: first | second". Older free text is detected on a best-effort basis.

Live chat defaults to Off. Alex only and All team allow one selected speaker at a time. Each call requires an explicit start, shares the displayed summary and microphone with OpenAI, and ends on navigation between speakers or after three minutes. This independent team billing path uses OPENAI_API_KEY and does not consume public demo tickets.

Saved cue playback works in every mode. Enable missing cue generation to create clips on first use during this signed-in session. Fixed scripts, delivery prompts and voice IDs determine the shared private clip cache. Enabling temporary narration sends changing summaries to OpenAI without saving the resulting audio to the clip store. Both options are separately billable and reset on lock. Never use sensitive content.

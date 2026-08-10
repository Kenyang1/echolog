// One-shot hand-off from the Review screen's "start over" to the Talk
// screen: the transcript comes back as a pre-filled type draft so the user
// can re-shape their words or re-record — never re-dictate from memory
// (SPEC §7: never lose the user's words).

let draft: string | null = null;

export function setRetryDraft(text: string): void {
  draft = text;
}

export function consumeRetryDraft(): string | null {
  const value = draft;
  draft = null;
  return value;
}

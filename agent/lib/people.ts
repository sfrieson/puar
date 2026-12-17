// The only two people Puar serves, keyed by Slack member ID. Slack only ever
// gives the model raw IDs (`U…`), and profile names can be nicknames or
// handles, so without this the model has to guess who is who — and sometimes
// guesses wrong. The Slack channel swaps these names in for the IDs before
// the model sees a message, so Puar never has to do the mapping itself.
//
// Find a member ID in Slack: click the person's name → View full profile →
// ⋮ menu → "Copy member ID".
export const PEOPLE: Readonly<Record<string, string>> = {
  U523WBU8H: "Steven",
  U52TZHKMG: "Amy",
};

export function nameForSlackId(userId: string | undefined): string | undefined {
  return userId ? PEOPLE[userId] : undefined;
}

// Names the known people @-mentioned in a message (`<@U123>` or
// `<@U123|label>`). eve keeps mention tokens in the message body as-is, so the
// channel adds these as a note next to the message.
export function mentionedPeople(text: string): string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(/<@([A-Z0-9]+)(?:\|[^>]*)?>/g)) {
    const name = PEOPLE[match[1]!];
    if (name) names.add(`<@${match[1]}> is ${name}`);
  }
  return [...names];
}

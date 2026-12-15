/** Key for the commissioner's letter to one owner, stored as an editor "copy" document. */
export function messageKey(season: number, ownerId: string): string {
  return `wrapped.${season}.message.${ownerId}`;
}

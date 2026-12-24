/** Names a seat can start with. Short, so they fit the top bar; none belongs to a character in town (Keith, Derek, Barry and the keepers). */
export const NAMES = [
  'Sheila', 'Nigel', 'Big Val', 'Gaz', 'Dot', 'Colin', 'Pam', 'Spud', 'Moira', 'Duncan', 'Bev', 'Norm',
  'Trish', 'Clive', 'Mags', 'Posh Tim', 'Babs', 'Desmond', 'Priya', 'Kofi', 'Ines', 'Yusuf', 'Mei', 'Rosa',
  'Olu', 'Aisha', 'Tomasz', 'Lucia', 'Fergus', 'Maureen', 'Dougie', 'Lorraine', 'Jaz', 'Winston', 'Tina', 'Raj',
  'Bernie', 'Carol', 'Mitch', 'Shaz', 'Gloria', 'Ned', 'Paulo', 'Wendy', 'Smudge', 'Hattie', 'Lionel', 'Other Dave',
];

/** A name nobody in `taken` has. Pass the old name too, so a new roll always changes it. */
export function randomName(taken: readonly string[] = []): string {
  const used = new Set(taken.map((n) => n.trim().toLowerCase()));
  const free = NAMES.filter((n) => !used.has(n.toLowerCase()));
  return free[Math.floor(Math.random() * free.length)]!;
}

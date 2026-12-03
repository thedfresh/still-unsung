/**
 * The number in a set type's name (item 97): "First set" and "Set 1" are 1. The plain type "Set"
 * (a show's one main set) is also 1, and `plain` says so. Other types (Encore, Soundcheck) have
 * none. The show editor's set moves, save rule 9 and the legacy import read it. Pure, with no
 * import, so the import runs it under Node.
 */

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

export function setNumberOf(label: string): { n: number; plain: boolean } | null {
  const text = label.trim().toLowerCase();
  if (text === "set") return { n: 1, plain: true };
  const word = /^([a-z]+) set$/.exec(text);
  if (word && ORDINALS.includes(word[1])) return { n: ORDINALS.indexOf(word[1]) + 1, plain: false };
  const digit = /^set (\d+)$/.exec(text);
  return digit ? { n: Number(digit[1]), plain: false } : null;
}

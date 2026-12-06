// The place module (architecture 2.7): the tree, its chains, what is inside a place, and the
// counts rolled up. The pure walks are in `src/lib/places/tree.ts`.
export { chainOf, insideOf, type PlaceCount, type PlaceTree } from "@/lib/places/tree";
export * from "./tree";
export { nameUse, type NameUse, type NameUseRow } from "@/lib/places/name-use";
export * from "./name-use";

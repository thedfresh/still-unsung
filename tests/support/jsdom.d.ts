// The part of jsdom's API the tests use (the package ships no types). The component tests get
// jsdom through Vitest; a database test parses a page's HTML with it directly.
declare module "jsdom" {
  export class JSDOM {
    constructor(html?: string);
    readonly window: Window & typeof globalThis;
  }
}

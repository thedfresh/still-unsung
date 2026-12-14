import { vi, type Mock } from "vitest";

/**
 * For component tests only: the list read of an admin index (the Shows index, the song list) as
 * the real read hook on a stubbed global fetch that answers `data()`, so a test sees the address
 * it asks for. Each row scrolled to is pushed to `scrolled`. Call it in `beforeEach`.
 */
export function stubIndexRead(fetchMock: Mock, data: () => unknown, scrolled: string[]): void {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: true, json: async () => data() }));
  vi.stubGlobal("fetch", fetchMock);
  scrolled.length = 0;
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.id);
  };
}

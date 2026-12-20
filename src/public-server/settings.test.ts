import { describe, expect, it } from "vitest";
import { readSettings } from "@/public-server/settings";

const DATABASE_URL = "postgresql://user:password@localhost:5432/test";

describe("readSettings", () => {
  it("gives the defaults: port 3100 on 127.0.0.1, Next.js at port 3000", () => {
    const settings = readSettings({ DATABASE_URL });
    expect(settings).toMatchObject({ port: 3100, host: "127.0.0.1" });
    expect(settings.next.href).toBe("http://127.0.0.1:3000/");
    expect(settings.storePages).toBe(false);
  });

  it("turns the stored pages on only for PUBLIC_SERVER_STORE_PAGES=on", () => {
    expect(readSettings({ DATABASE_URL, PUBLIC_SERVER_STORE_PAGES: "on" }).storePages).toBe(true);
    expect(readSettings({ DATABASE_URL, PUBLIC_SERVER_STORE_PAGES: "off" }).storePages).toBe(false);
    expect(() => readSettings({ DATABASE_URL, PUBLIC_SERVER_STORE_PAGES: "yes" })).toThrow('PUBLIC_SERVER_STORE_PAGES must be "on" or "off", not "yes".');
  });

  it("reads PORT, HOST and the Next.js address", () => {
    const settings = readSettings({ DATABASE_URL, PORT: "4000", HOST: "0.0.0.0", PUBLIC_SERVER_NEXT_URL: "http://localhost:3001" });
    expect(settings).toMatchObject({ port: 4000, host: "0.0.0.0" });
    expect(settings.next.origin).toBe("http://localhost:3001");
  });

  it("stops with a message that names each bad setting", () => {
    expect(() => readSettings({ PORT: "web", PUBLIC_SERVER_NEXT_URL: "https://example.org" })).toThrow(
      'The plain public server cannot start:\n- PORT must be a port number, not "web".\n- PUBLIC_SERVER_NEXT_URL must be an http:// address of the Next.js server.\n- DATABASE_URL is not set.',
    );
    expect(() => readSettings({ DATABASE_URL, PUBLIC_SERVER_NEXT_URL: "not an address" })).toThrow('PUBLIC_SERVER_NEXT_URL must be an address, not "not an address".');
  });
});

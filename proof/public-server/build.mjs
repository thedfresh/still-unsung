import { build } from "rolldown";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../..");
const stub = (f) => path.join(import.meta.dirname, "stubs", f);
await build({
  input: path.join(import.meta.dirname, "server.tsx"),
  platform: "node",
  tsconfig: path.join(root, "tsconfig.json"),
  transform: { jsx: { runtime: "automatic" } },
  external: (id) => /^(react\/|react-dom|pg|@prisma\/|react-markdown|remark-|zod|unified)/.test(id) || id.startsWith("node:"),
  plugins: [{
    name: "proof-alias",
    resolveId(id, importer) {
      if (id === "react-real") return { id: "react", external: true };
      if (id === "react" && !importer?.endsWith("stubs/react.ts")) return stub("react.ts");
      if (id === "next/navigation") return stub("next-navigation.ts");
      if (["next/server", "next/headers", "next/image"].includes(id)) return stub("next-misc.ts");
      if (id === "@/components/ui/public-text") return stub("public-text.tsx");
      if (id.startsWith("@/")) return this.resolve(path.join(root, "src", id.slice(2)), importer, { skipSelf: true });
      return null;
    },
  }],
  output: { file: path.join(import.meta.dirname, "dist/server.mjs"), format: "esm" },
});
console.log("built");

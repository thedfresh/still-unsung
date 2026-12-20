// The script files of each browser entry (HSA-619): the build writes them to `assets.json`, and a
// page lists them all as `<link rel="modulepreload">`. No imports, so Node can load this file.

/** What the build knows of one output file: its name, whether it is an entry, and the files it imports. */
export interface BuiltChunk {
  name: string;
  fileName: string;
  isEntry: boolean;
  imports: readonly string[];
}

/**
 * Every file each entry loads: the entry first, then each file it imports, and their imports, once
 * each. Only static imports count: the browser fetches them before the entry runs. Addresses are
 * `prefix` and the file name.
 */
export function islandFiles(chunks: readonly BuiltChunk[], prefix: string): Record<string, string[]> {
  const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const files: Record<string, string[]> = {};
  for (const entry of chunks.filter((chunk) => chunk.isEntry)) {
    const found: string[] = [];
    const visit = (fileName: string) => {
      if (found.includes(fileName)) return;
      found.push(fileName);
      for (const imported of byFile.get(fileName)?.imports ?? []) visit(imported);
    };
    visit(entry.fileName);
    files[entry.name] = found.map((fileName) => `${prefix}${fileName}`);
  }
  return files;
}

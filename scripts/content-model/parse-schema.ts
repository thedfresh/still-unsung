/**
 * Read `prisma/schema.prisma` and describe each model and enum as plain data. The result is
 * checked in as `src/lib/content-model.json`, so the app can validate edits to any content table
 * without importing Prisma. A test fails when the checked-in file is out of date.
 */

import type { ContentModel, FieldInfo, ModelInfo } from "../../src/lib/content-model-types.ts";

const SCALARS = new Set(["String", "Int", "Boolean", "DateTime", "Json", "Float", "Decimal", "BigInt", "Bytes"]);

function snake(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();
}

/** The value of a literal `@default(...)`: a boolean, a number, an enum name or `[]`. Else undefined. */
function literalDefault(attrs: string): FieldInfo["default"] {
  const match = /@default\(([^()]*(?:\([^()]*\))?[^()]*)\)/.exec(attrs);
  if (!match) return undefined;
  const text = match[1].trim();
  if (text === "true") return true;
  if (text === "false") return false;
  if (text === "[]") return [];
  if (/^-?\d+$/.test(text)) return Number(text);
  if (/^[A-Z][A-Z0-9_]*$/.test(text)) return text;
  return undefined;
}

/** One code line of a block, with the doc comment (`///` lines) just above it. */
interface BlockLine {
  code: string;
  doc: string;
}

function blocks(source: string, keyword: "model" | "enum" | "view"):Array<{ name: string; lines: BlockLine[] }> {
  const out: Array<{ name: string; lines: BlockLine[] }> = [];
  const re = new RegExp(`^${keyword}\\s+(\\w+)\\s*\\{([\\s\\S]*?)^\\}`, "gm");
  for (const match of source.matchAll(re)) {
    const lines: BlockLine[] = [];
    let doc: string[] = [];
    for (const raw of match[2].split("\n")) {
      const docLine = /^\s*\/\/\/(.*)$/.exec(raw);
      if (docLine) {
        doc.push(docLine[1].trim());
        continue;
      }
      const code = raw.replace(/\/\/.*$/, "").trim();
      if (code.length === 0) continue;
      lines.push({ code, doc: doc.join(" ") });
      doc = [];
    }
    out.push({ name: match[1], lines });
  }
  return out;
}

/** The schema's marks in a field's doc comment (prisma/schema.prisma, "HOW TO READ IT", point 6). */
const PRIVATE_MARK = /\bPRIVATE\b/;
const AGENT_READ_ONLY_MARK = /\bAGENT-READ-ONLY\b/;

export function parseSchema(source: string): ContentModel {
  const enums: Record<string, string[]> = {};
  for (const block of blocks(source, "enum")) enums[block.name] = block.lines.map((l) => l.code).filter((l) => /^\w+$/.test(l));

  const raw = blocks(source, "model");
  const modelNames = new Set(raw.map((m) => m.name));
  // A database view (`view` block) is read only: a relation to it is skipped like any relation.
  const viewNames = new Set(blocks(source, "view").map((v) => v.name));
  const entityKinds = new Set(enums.EntityKind ?? []);
  const models: Record<string, ModelInfo> = {};

  for (const block of raw) {
    const fields: Record<string, FieldInfo> = {};
    const fkByColumn: Record<string, string> = {};
    let table = block.name;
    let hasEntityRelation = false;
    for (const { code: line, doc } of block.lines) {
      const map = /^@@map\("([^"]+)"\)/.exec(line);
      if (map) table = map[1];
      if (line.startsWith("@@")) continue;
      const field = /^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/.exec(line);
      if (!field) continue;
      const [, name, type, list, optional, attrs] = field;
      if (viewNames.has(type)) continue;
      if (modelNames.has(type)) {
        const relation = /@relation\([^)]*fields:\s*\[([^\]]+)\]/.exec(attrs);
        if (relation) {
          const columns = relation[1].split(",").map((c) => c.trim());
          for (const column of columns) {
            const lower = type.charAt(0).toLowerCase() + type.slice(1);
            if (columns.length === 1 || column === `${lower}Id`) fkByColumn[column] = type;
          }
          if (type === "Entity" && columns.length === 1 && columns[0] === "id") hasEntityRelation = true;
        }
        continue;
      }
      if (!SCALARS.has(type) && !(type in enums)) throw new Error(`Unknown type ${type} on ${block.name}.${name}`);
      const info: FieldInfo = { type, required: !optional && !list, list: Boolean(list), hasDefault: attrs.includes("@default(") };
      if (type in enums) info.enum = enums[type];
      const literal = literalDefault(attrs);
      if (literal !== undefined) info.default = literal;
      const db = /@db\.(Date|Time)\b/.exec(attrs);
      if (db) info.dbType = db[1] as "Date" | "Time";
      const varChar = /@db\.VarChar\((\d+)\)/.exec(attrs);
      if (varChar) info.maxLength = Number(varChar[1]);
      if (/@id\b/.test(attrs)) info.isId = true;
      if (attrs.includes("@updatedAt")) info.isUpdatedAt = true;
      if (PRIVATE_MARK.test(doc)) info.private = true;
      if (AGENT_READ_ONLY_MARK.test(doc)) info.agentReadOnly = true;
      fields[name] = info;
    }
    for (const [column, target] of Object.entries(fkByColumn)) if (fields[column]) fields[column].fk = target;
    const kind = snake(block.name);
    models[block.name] = {
      delegate: block.name.charAt(0).toLowerCase() + block.name.slice(1),
      table,
      fields,
      entityKind: hasEntityRelation && entityKinds.has(kind) ? kind : null,
    };
  }
  return { enums, models };
}

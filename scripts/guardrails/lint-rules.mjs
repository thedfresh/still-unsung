// Guardrail lint rules (docs/CONVENTIONS.md, "Principles"). They read the syntax tree, not the
// text, so a comment or a string that only mentions a name never trips them.
//
// - folder-boundaries: a record type's folder never imports from another type's folder.
// - rule-identifiers: the names that carry a data rule appear only in the rule's own folder.
// - raw-sql: raw SQL only in the named foundation folders.
//
// The folders and today's exceptions are in lint-config.mjs. Each exception is a file (or, for
// folder boundaries, an import) that a later ticket moves; that ticket deletes the entry.
import path from "node:path";

/** The file's path from the repository root, with forward slashes. */
function relativeFile(context) {
  return path.relative(context.cwd, context.filename).split(path.sep).join("/");
}

function within(file, folders) {
  return folders.some((folder) => file.startsWith(folder));
}

// ---------------------------------------------------------------------------------------------
// Folder boundaries

const TYPE_FOLDERS = [
  // src/components/ui/<type>/
  { pattern: /^src\/components\/ui\/(band|person|place|show|song)\//, type: (m) => (m[1] === "song" ? "work" : m[1]) },
  // src/lib/data/public/<type>.ts and <type>-<part>.ts
  { pattern: /^src\/lib\/data\/public\/(band|person|place|show|work)(?:-[a-z-]+)?$/, type: (m) => m[1] },
];

/** The record type a file belongs to, or null for a shared file. `file` has no extension. */
export function recordTypeOf(file) {
  for (const { pattern, type } of TYPE_FOLDERS) {
    const match = pattern.exec(file);
    if (match) return type(match);
  }
  return null;
}

/** Resolves an import to a path from the repository root without extension, or null for a package. */
export function resolveImport(fromFile, source) {
  let target;
  if (source.startsWith("@/")) target = `src/${source.slice(2)}`;
  else if (source.startsWith(".")) target = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), source));
  else return null;
  return target.replace(/\.(ts|tsx|mjs|js)$/, "");
}

const folderBoundaries = {
  meta: {
    type: "problem",
    docs: { description: "A record type's folder never imports from another type's folder." },
    schema: false,
    messages: {
      crossType:
        "A {{from}} file imports from the {{to}} folder ({{target}}). Move the shared part to a shared folder named for its job (docs/CONVENTIONS.md, principle 3).",
    },
  },
  create(context) {
    const file = relativeFile(context);
    const fileNoExt = file.replace(/\.(ts|tsx)$/, "");
    const from = recordTypeOf(fileNoExt);
    if (!from) return {};
    const exceptions = new Set(context.options[0]?.exceptions ?? []);
    function check(node) {
      if (!node.source || typeof node.source.value !== "string") return;
      const target = resolveImport(file, node.source.value);
      if (!target) return;
      const to = recordTypeOf(target);
      if (!to || to === from) return;
      if (exceptions.has(`${fileNoExt} -> ${target}`)) return;
      context.report({ node: node.source, messageId: "crossType", data: { from, to, target } });
    }
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

// ---------------------------------------------------------------------------------------------
// Rule identifiers

const COMPARISON = new Set(["<", ">", "<=", ">=", "==", "===", "!=", "!==", "-"]);
const RANGE_KEYS = new Set(["lt", "lte", "gt", "gte", "asc", "desc", "sort"]);
const SORT_VALUES = new Set(["asc", "desc"]);
const SORT_KEYS = new Set(["sort"]);

function propertyName(node) {
  if (!node) return null;
  if (node.type === "Identifier") return node.name;
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  return null;
}

function memberName(node) {
  if (node?.type === "ChainExpression") return memberName(node.expression);
  if (node?.type === "TSNonNullExpression") return memberName(node.expression);
  // `(a.dateYear ?? 0) - (b.dateYear ?? 0)` compares the date part too.
  if (node?.type === "LogicalExpression" && node.operator === "??") return memberName(node.left);
  if (node?.type === "MemberExpression") return node.computed ? propertyName(node.property) : node.property.name;
  if (node?.type === "Identifier") return node.name;
  return null;
}

/**
 * Finds every use of a rule's names in a file. Each kind gives the visitor for one group of
 * names: `identifiers` (any name or property key), `literals` (string values and `Enum.VALUE`),
 * `dateFields` (a comparison or a Prisma range or sort on the named fields; a check against null
 * is allowed), `sortFields` (a Prisma sort on the named fields). One group uses `dateFields` or
 * `sortFields`, not both.
 */
function visitorsFor(group, report) {
  const visitors = {};
  if (group.identifiers) {
    const names = new Set(group.identifiers);
    visitors.Identifier = (node) => {
      if (names.has(node.name)) report(node, node.name);
    };
    visitors.JSXIdentifier = visitors.Identifier;
  }
  if (group.literals) {
    const values = new Set(group.literals);
    const enums = new Set(group.enums ?? []);
    visitors.Literal = (node) => {
      if (typeof node.value === "string" && values.has(node.value)) report(node, JSON.stringify(node.value));
    };
    visitors.MemberExpression = (node) => {
      if (node.object.type === "Identifier" && enums.has(node.object.name) && values.has(memberName(node))) {
        report(node, `${node.object.name}.${memberName(node)}`);
      }
    };
  }
  if (group.dateFields) {
    const fields = new Set(group.dateFields);
    visitors.BinaryExpression = (node) => {
      if (!COMPARISON.has(node.operator)) return;
      // "Is the part known?" (`dateYear === null`) is no order: wording asks it.
      if (isNullish(node.left) || isNullish(node.right)) return;
      const name = [memberName(node.left), memberName(node.right)].find((n) => fields.has(n));
      if (name) report(node, `${name} ${node.operator}`);
    };
    visitors.Property = keyedProperty(fields, RANGE_KEYS, RANGE_KEYS, (node, key) => report(node, `${key} range or sort`));
  }
  if (group.sortFields) {
    // A Prisma sort on a name (`orderBy: { name: "asc" }`): the name sort is in code.
    const fields = new Set(group.sortFields);
    visitors.Property = keyedProperty(fields, SORT_VALUES, SORT_KEYS, (node, key) => report(node, `a sort on ${key}`));
  }
  return visitors;
}

/**
 * A visitor for `{ <field>: <value> }` where the field is one of `fields` and the value is one of
 * `values` ("asc") or an object with one of `keys` (`{ sort: "asc" }`, `{ gte: 1978 }`).
 */
function keyedProperty(fields, values, keys, found) {
  return (node) => {
    const key = propertyName(node.key);
    if (!fields.has(key)) return;
    const value = node.value;
    const isValue = value.type === "Literal" && values.has(value.value);
    const hasKey = value.type === "ObjectExpression" && value.properties.some((p) => keys.has(propertyName(p.key)));
    if (isValue || hasKey) found(node, key);
  };
}

function isNullish(node) {
  return (node?.type === "Literal" && node.value === null) || (node?.type === "Identifier" && node.name === "undefined");
}

const ruleIdentifiers = {
  meta: {
    type: "problem",
    docs: { description: "The names that carry a data rule appear only in the rule's own folder." },
    schema: false,
    messages: {
      outside:
        "{{what}} decides {{rule}}. Only {{owners}} may use it: call that module instead (docs/CONVENTIONS.md, principle 1).",
    },
  },
  create(context) {
    const file = relativeFile(context);
    const merged = {};
    for (const group of context.options[0]?.groups ?? []) {
      if (within(file, group.owners) || (group.exceptions ?? []).includes(file)) continue;
      const report = (node, what) =>
        context.report({ node, messageId: "outside", data: { what, rule: group.rule, owners: group.owners.join(", ") } });
      for (const [selector, visit] of Object.entries(visitorsFor(group, report))) {
        const before = merged[selector];
        merged[selector] = before ? (node) => (before(node), visit(node)) : visit;
      }
    }
    return merged;
  },
};

// ---------------------------------------------------------------------------------------------
// Raw SQL

const RAW_SQL = new Set(["$queryRaw", "$queryRawUnsafe", "$executeRaw", "$executeRawUnsafe"]);
const PRISMA_SQL = new Set(["sql", "raw", "join"]);

const rawSql = {
  meta: {
    type: "problem",
    docs: { description: "Raw SQL only in the named foundation folders." },
    schema: false,
    messages: {
      outside:
        "Raw SQL ({{what}}) belongs in {{owners}}. Read through the typed client or a foundation module (docs/CONVENTIONS.md, principle 1).",
    },
  },
  create(context) {
    const file = relativeFile(context);
    const { owners = [], exceptions = [] } = context.options[0] ?? {};
    if (within(file, owners) || exceptions.includes(file)) return {};
    return {
      MemberExpression(node) {
        const name = memberName(node);
        const isPrismaSql = node.object.type === "Identifier" && node.object.name === "Prisma" && PRISMA_SQL.has(name);
        if (RAW_SQL.has(name) || isPrismaSql) {
          const what = isPrismaSql ? `Prisma.${name}` : name;
          context.report({ node, messageId: "outside", data: { what, owners: owners.join(", ") } });
        }
      },
    };
  },
};

const plugin = {
  meta: { name: "guardrails" },
  rules: { "folder-boundaries": folderBoundaries, "rule-identifiers": ruleIdentifiers, "raw-sql": rawSql },
};

export default plugin;

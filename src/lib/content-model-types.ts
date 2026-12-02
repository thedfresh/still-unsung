/** The shape of `content-model.json`, written by `scripts/content-model/`. */
export interface FieldInfo {
  type: string;
  required: boolean;
  list: boolean;
  hasDefault: boolean;
  /** The column default when it is a plain value (not `now()` or a generated ID). */
  default?: string | number | boolean | never[];
  /** The model a foreign key column points at. */
  fk?: string;
  /** The values of an enum type. */
  enum?: string[];
  /** `Date` for `@db.Date`, `Time` for `@db.Time`: the column keeps only that part. */
  dbType?: "Date" | "Time";
  /** The length limit of a `@db.VarChar(n)` column. */
  maxLength?: number;
  isId?: boolean;
  isUpdatedAt?: boolean;
  /** The schema marks the field `PRIVATE`: no public read selects it (item 47). */
  private?: boolean;
  /** The schema marks the field `AGENT-READ-ONLY`: the agent's tools never set it. */
  agentReadOnly?: boolean;
}

export interface ModelInfo {
  /** The Prisma client property for the model (`show`, `placeName`). */
  delegate: string;
  table: string;
  /** Scalar columns only; relation fields are left out. */
  fields: Record<string, FieldInfo>;
  /** Set when the model's `id` is a shared record ID (a row in `entities` has the same ID). */
  entityKind: string | null;
}

export interface ContentModel {
  enums: Record<string, string[]>;
  models: Record<string, ModelInfo>;
}

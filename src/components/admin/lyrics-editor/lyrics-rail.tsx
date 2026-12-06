"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { ChangeItem } from "@/components/admin/record-panel/record-panel";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { versionName, type LyricsEditData, type VersionDraft } from "@/lib/lyrics/draft";

const TABS = [
  { key: "varied", label: "Where it varied" },
  { key: "history", label: "History" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/** The variants of the opened version, each with where it is used (HSA-371 declares and edits them). */
function WhereItVaried({ data, version }: { data: LyricsEditData; version: VersionDraft | null }) {
  const stored = version?.id == null ? undefined : data.versions.find((v) => v.id === version.id);
  if (!version) return <p>Open a version to see where it varied.</p>;
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-semibold">Variants of {versionName(version)}</h2>
      {!stored || stored.variants.length === 0 ? (
        <p className={HINT_CLASS}>No variant of this version yet.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {stored.variants.map((variant) => (
            <li key={variant.id}>
              {variant.name} <span className={HINT_CLASS}>· {variant.usedAtWords}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The newest changes of the work and its versions, each with Undo. Undo waits while the draft has unsaved changes. */
function History({ data, leave, unsaved }: { data: LyricsEditData; leave: () => void; unsaved: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-semibold">Saved changes to these versions</h2>
      {data.history.length === 0 ? (
        <p>No changes saved yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.history.map((line) => (
            <ChangeItem key={line.changesetId} line={line} leave={leave} unsaved={unsaved} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The right rail of the lyric page (HSA-369): "Where it varied", the variants of the opened
 * version, and "History", the saved changes with Undo. ← and → move between the tabs.
 */
export function LyricsRail({ data, version, leave, unsaved }: { data: LyricsEditData; version: VersionDraft | null; leave: () => void; unsaved: boolean }) {
  const [tab, setTab] = useState<Tab>("varied");
  const id = useId();
  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.key === tab) + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length].key;
    setTab(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Beside the versions" className="flex gap-2 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.key}
            id={`${id}-${t.key}`}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            aria-controls={`${id}-${t.key}-panel`}
            tabIndex={tab === t.key ? 0 : -1}
            className={`min-h-11 px-2 text-small font-semibold ${tab === t.key ? "border-b-2 border-gold-darker text-ink" : "text-muted"}`}
            onClick={() => setTab(t.key)}
            onKeyDown={onKey}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id={`${id}-${tab}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`}>
        {tab === "varied" ? <WhereItVaried data={data} version={version} /> : <History data={data} leave={leave} unsaved={unsaved} />}
      </div>
    </div>
  );
}

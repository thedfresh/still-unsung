import type { ComponentPropsWithoutRef, ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { TABLE_CLASS, TABLE_WRAP_CLASS, TD_CLASS, TH_CLASS } from "@/components/ui/styles";
import { OUTSIDE_LINK } from "@/lib/outside-link";
import { OUTSIDE_LINK_NOTE } from "@/lib/data/wording";

/** Headings start at level 2, because the page already has its level 1 heading. */
const components = {
  h1: (props: ComponentPropsWithoutRef<"h2">) => <h2 className="mt-4 text-xl font-semibold" {...props} />,
  h2: (props: ComponentPropsWithoutRef<"h3">) => <h3 className="mt-4 text-lg font-semibold" {...props} />,
  h3: (props: ComponentPropsWithoutRef<"h4">) => <h4 className="mt-3 font-semibold" {...props} />,
  h4: (props: ComponentPropsWithoutRef<"h5">) => <h5 className="mt-3 font-semibold" {...props} />,
  h5: (props: ComponentPropsWithoutRef<"h6">) => <h6 className="mt-3 font-semibold" {...props} />,
  h6: (props: ComponentPropsWithoutRef<"h6">) => <h6 className="mt-3 font-semibold" {...props} />,
  ul: (props: ComponentPropsWithoutRef<"ul">) => <ul className="list-disc pl-6" {...props} />,
  ol: (props: ComponentPropsWithoutRef<"ol">) => <ol className="list-decimal pl-6" {...props} />,
  code: (props: ComponentPropsWithoutRef<"code">) => <code className="break-words rounded bg-black/10 px-1 font-mono text-sm" {...props} />,
  pre: (props: ComponentPropsWithoutRef<"pre">) => (
    // A code block is a plain tinted block, not a card: the text often sits inside a box already.
    <pre className="min-w-0 overflow-x-auto rounded-control bg-surface p-3 font-mono text-small" tabIndex={0}>
      {props.children}
    </pre>
  ),
  table: (props: ComponentPropsWithoutRef<"table">) => (
    <div className={TABLE_WRAP_CLASS} role="region" aria-label="Table" tabIndex={0}>
      <table className={TABLE_CLASS} {...props} />
    </div>
  ),
  th: (props: ComponentPropsWithoutRef<"th">) => <th className={`${TH_CLASS} align-top`} {...props} />,
  td: (props: ComponentPropsWithoutRef<"td">) => <td className={`${TD_CLASS} align-top`} {...props} />,
  // A body never makes a live link or image in the admin: both show as text.
  a: ({ children }: ComponentPropsWithoutRef<"a">) => <span className="underline">{children}</span>,
  img: ({ alt }: ComponentPropsWithoutRef<"img">) => <span>{alt}</span>,
};

/** A public link: an address of this site or an outside web address is live. Any other link shows as text. */
function PublicLink({ href, children }: ComponentPropsWithoutRef<"a">) {
  if (href?.startsWith("/") && !href.startsWith("//")) {
    return <a href={href} className="underline">{children}</a>;
  }
  if (href && /^https?:\/\//i.test(href)) {
    return <a href={href} className="underline" {...OUTSIDE_LINK}>{children}<span className="sr-only"> {OUTSIDE_LINK_NOTE}</span></a>;
  }
  return <span className="underline">{children}</span>;
}

/** The tree is a hast root: just the parts the two plugins below read and write. */
interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, string>;
  children?: HastNode[];
}

/** An empty marker element, where `leading` or `trailing` goes. */
const marker = (place: "dataLeading" | "dataTrailing"): HastNode => ({ type: "element", tagName: "span", properties: { [place]: "" }, children: [] });

/** Put the marker at the start of the first paragraph; when the text starts with another block, in a paragraph of its own. */
function rehypeLeading() {
  return (tree: HastNode) => {
    const children = tree.children ?? [];
    const first = children.find((node) => node.type === "element");
    if (first?.tagName === "p") first.children = [marker("dataLeading"), ...(first.children ?? [])];
    else children.unshift({ type: "element", tagName: "p", properties: {}, children: [marker("dataLeading")] });
    tree.children = children;
  };
}

/** Put the marker at the end of the last paragraph; when the text ends with another block, in a paragraph of its own. */
function rehypeTrailing() {
  return (tree: HastNode) => {
    const children = tree.children ?? [];
    const last = [...children].reverse().find((node) => node.type === "element");
    if (last?.tagName === "p") last.children = [...(last.children ?? []), marker("dataTrailing")];
    else children.push({ type: "element", tagName: "p", properties: {}, children: [marker("dataTrailing")] });
    tree.children = children;
  };
}

/**
 * Markdown as formatted text. Raw HTML in the source is not parsed: it shows as plain text.
 * With `links` (public pages) a link is live; without it (admin) a link shows as text.
 * `leading` sits inline at the start of the first paragraph, such as a speaker's name; `trailing`
 * at the end of the last one, such as footnote marks.
 */
export function MarkdownBody({ source, links = false, leading, trailing }: { source: string; links?: boolean; leading?: ReactNode; trailing?: ReactNode }) {
  const base = links ? { ...components, a: PublicLink } : components;
  const parts =
    leading === undefined && trailing === undefined
      ? { components: base, rehypePlugins: [] }
      : {
          components: {
            ...base,
            span: (props: ComponentPropsWithoutRef<"span">) => {
              if ("data-leading" in props) return <>{leading}</>;
              return "data-trailing" in props ? <>{trailing}</> : <span {...props} />;
            },
          },
          rehypePlugins: [...(leading === undefined ? [] : [rehypeLeading]), ...(trailing === undefined ? [] : [rehypeTrailing])],
        };
  return (
    <div className="flex flex-col gap-3 break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={parts.rehypePlugins} components={parts.components}>
        {source}
      </ReactMarkdown>
    </div>
  );
}

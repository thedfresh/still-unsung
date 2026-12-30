import { PAGE_COLUMN, PAGE_TITLE } from "@/components/ui/styles";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { bandThemeClass } from "@/lib/band-theme";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME, contactEmail } from "@/lib/site-config";

// The contact page, as one module that both servers draw (HSA-612): the Next.js route
// (`src/app/(public)/contact/page.tsx`) and the plain public server (`src/public-server/`).

/** The contact page's metadata. */
export async function contactPageMetadata(): Promise<Metadata> {
  return pageMetadata({ title: `Contact – ${SITE_NAME}`, description: `How to write to the people who run ${SITE_NAME}.`, path: "/contact" });
}

/** Contact (A6.5): one email address, read from the setting `CONTACT_EMAIL`. */
async function ContactAddress() {
  await connection(); // The setting is read at request time, never baked into the build.
  const email = contactEmail();
  return email ? (
    <p className="text-body">
      Email:{" "}
      <a href={`mailto:${email}`} className="underline hover:text-gold-darker">
        {email}
      </a>
    </p>
  ) : (
    <p className="text-body">The contact address is not set yet.</p>
  );
}

/** The contact page's article. */
export function ContactArticle() {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} ${PAGE_COLUMN} flex flex-col gap-4 py-6 *:max-w-3xl`}>
      <h1 className={PAGE_TITLE}>Contact</h1>
      <p className="text-body">
        Write to us to correct a fact, add a show, or ask for the removal of material that you own.
      </p>
      <Suspense fallback={null}>
        <ContactAddress />
      </Suspense>
    </article>
  );
}

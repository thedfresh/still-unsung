import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { bandThemeClass } from "@/lib/band-theme";
import { SITE_NAME, contactEmail } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: `Contact – ${SITE_NAME}`,
    description: `How to write to the people who run ${SITE_NAME}.`,
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}/contact` },
  };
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

export default function ContactPage() {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Contact</h1>
      <p className="text-body">
        Write to us to correct a fact, add a show, or ask for the removal of material that you own.
      </p>
      <Suspense fallback={null}>
        <ContactAddress />
      </Suspense>
    </article>
  );
}

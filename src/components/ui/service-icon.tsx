import Image from "next/image";
import type { ListeningService } from "@/lib/listening-services";
import { OUTSIDE_LINK_NOTE, releaseLinkName } from "@/lib/data/wording";
import type { YOUTUBE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
import { OUTSIDE_LINK } from "@/lib/outside-link";

/**
 * The official icons of the services we link to (item 230), by the link type's name. Each file is
 * the company's own artwork (THIRD_PARTY.md): never recolour or redraw it. The sizes keep each
 * file's proportions, and Spotify's rule that its icon is at least 21 pixels.
 */
type LinkedService = ListeningService | typeof YOUTUBE_LINK_SYSTEM;

const ICONS: Record<LinkedService, { src: string; width: number; height: number }> = {
  "Apple Music": { src: "/images/services/apple-music.png", width: 24, height: 24 },
  "Spotify": { src: "/images/services/spotify.svg", width: 25, height: 24 },
  "YouTube": { src: "/images/services/youtube.svg", width: 29, height: 20 },
};

/** A service's icon. Decoration only: the link around it has the name. */
export function ServiceIcon({ service }: { service: LinkedService }) {
  return <Image {...ICONS[service]} alt="" unoptimized className="block shrink-0" />;
}

/**
 * A release's links to the listening services, each its official icon. The link's name is "Live '85
 * on Spotify": said in full to a screen reader, and the icon's tooltip.
 */
export function ServiceLinks({ title, links }: { title: string; links: readonly { service: LinkedService; url: string }[] }) {
  return links.map((link) => (
    <a
      key={link.service}
      href={link.url}
      {...OUTSIDE_LINK}
      title={releaseLinkName(title, link.service)}
      data-listen={link.service}
      className="inline-flex min-h-6 min-w-6 items-center justify-center"
    >
      <ServiceIcon service={link.service} />
      <span className="sr-only">
        {releaseLinkName(title, link.service)} {OUTSIDE_LINK_NOTE}
      </span>
    </a>
  ));
}

import Image from "next/image";
import type { ListeningService } from "@/lib/listening-services";
import type { YOUTUBE_LINK_SYSTEM } from "@/lib/recordings/archive-links";

/**
 * The official icons of the services we link to (item 230), by the link type's name. Each file is
 * the company's own artwork (THIRD_PARTY.md): never recolour or redraw it. The sizes keep each
 * file's proportions, and Spotify's rule that its icon is at least 21 pixels.
 */
const ICONS: Record<ListeningService | typeof YOUTUBE_LINK_SYSTEM, { src: string; width: number; height: number }> = {
  "Apple Music": { src: "/images/services/apple-music.png", width: 24, height: 24 },
  "Spotify": { src: "/images/services/spotify.svg", width: 25, height: 24 },
  "YouTube": { src: "/images/services/youtube.svg", width: 29, height: 20 },
};

/** A service's icon. Decoration only: the link around it has the name. */
export function ServiceIcon({ service }: { service: keyof typeof ICONS }) {
  return <Image {...ICONS[service]} alt="" unoptimized className="block shrink-0" />;
}

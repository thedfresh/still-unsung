/**
 * The listening services a reader sees on a release, in the order they show (item 230). A stored ID
 * of any other service (YouTube Music, Amazon Music, Tidal) stays stored and shows nowhere.
 */
export const LISTENING_SERVICES = ["Apple Music", "Spotify"] as const;

export type ListeningService = (typeof LISTENING_SERVICES)[number];

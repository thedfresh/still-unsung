import { createElement } from "react";
export async function connection() {}
export async function headers() { return new Headers(); }
export async function cookies() { return { get: () => undefined }; }
export default function Image({ preload: _p, priority: _q, ...props }: Record<string, unknown>) { return createElement("img", props); }

import { navigationStarted } from "@/lib/busy";

export function onRouterTransitionStart(url: string, type: "push" | "replace" | "traverse") {
  // Back and forward usually come straight from the cache.
  if (type !== "traverse") navigationStarted(url);
}

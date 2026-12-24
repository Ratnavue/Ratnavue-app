import type { Messages } from "@/lib/translations";

// What the browser gets of the message catalogs. Emails are written on the
// server only, and the back office's words are only needed on its own pages:
// sending them with every storefront page would make each one heavier for
// shoppers. The admin layout gives its pages the admin namespaces too.
const SERVER_ONLY = ["emails"];
const ADMIN_ONLY = ["admin", "externalBuyers"];

export function clientMessages(all: Messages, options: { admin: boolean }): Messages {
  const leaveOut = options.admin ? SERVER_ONLY : [...SERVER_ONLY, ...ADMIN_ONLY];
  return Object.fromEntries(Object.entries(all).filter(([namespace]) => !leaveOut.includes(namespace)));
}

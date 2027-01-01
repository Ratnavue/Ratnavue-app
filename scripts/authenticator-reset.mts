// Emergency: turn off the authenticator app for one account, straight in
// the database, when nobody can do it from the site (above all the only
// admin locked out of their own account). See lib/authenticator-reset.ts.
//
//   npm run authenticator:reset -- you@example.com          asks before changing anything
//   npm run authenticator:reset -- you@example.com --check  only shows the account
//   npm run authenticator:reset -- you@example.com --yes    no question (for when there's no keyboard)
//
// Needs DATABASE_URL in .env (the database password): nothing on the
// website can run it. The account is emailed that it was turned off.
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { emergencyResetAuthenticator } from "../src/lib/authenticator-reset";
import { prisma } from "../src/lib/prisma";

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--"));
const checkOnly = args.includes("--check");
const noQuestion = args.includes("--yes");

async function main(): Promise<number> {
  if (!email) {
    console.error("Usage: npm run authenticator:reset -- <sign-in email> [--check | --yes]");
    return 2;
  }
  const found = await emergencyResetAuthenticator(email, { apply: false });
  if (found.status === "notFound") {
    console.error(`No account signs in with ${email}.`);
    return 1;
  }
  const u = found.user;
  console.log(`Account:        ${u.name ?? "(no name)"} <${u.email}>, ${u.role}`);
  if (found.status === "alreadyOff") {
    console.log("Authenticator:  off already. It signs in with its password alone; nothing to do.");
    return 0;
  }
  console.log(`Authenticator:  on since ${u.since!.toISOString().slice(0, 10)}, ${u.backupCodesLeft} backup code(s) left`);
  if (checkOnly) return 0;

  if (!noQuestion) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question("Turn it off? It will sign in with its password alone until set up again. Type RESET to confirm: ");
    rl.close();
    if (answer.trim() !== "RESET") {
      console.log("Nothing changed.");
      return 1;
    }
  }

  const done = await emergencyResetAuthenticator(email, { apply: true });
  if (done.status !== "reset") {
    console.log("It was turned off in the meantime; nothing changed.");
    return 0;
  }
  console.log("Done: the authenticator is off. Sign in with the password, then set it up again under Account → Change password.");
  console.log(done.emailed ? `Emailed ${u.email} that it was turned off.` : "The notice email could not be sent (check the email settings in .env); the reset itself is done.");
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

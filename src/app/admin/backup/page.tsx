import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { Panel } from "@/components/admin/ledger/Panel";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { periodPresets, todayInColombo } from "@/lib/trade-shared";

// Plain forms rather than links: Next would prefetch or intercept a link, and
// these answer with a file.
export default async function BackupPage() {
  const last = await prisma.activityLog.findFirst({ where: { summary: "Downloaded a backup" }, orderBy: { createdAt: "desc" }, select: { createdAt: true, byName: true } });
  const year = periodPresets(todayInColombo()).find((p) => p.label === "This year")!;
  return (
    <div className="max-w-3xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Backup &amp; Excel</h1>

      <Panel className="mt-6" title="Accounts in Excel" hint="Store sales, private sales, returns, payments, expenses, tax, lots and unsold stock, each on its own sheet. Made for your accountant.">
        <form data-download action="/admin/backup/excel" className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="from">From</Label>
            <Input id="from" name="from" type="date" required defaultValue={year.from} />
          </div>
          <div>
            <Label htmlFor="to">To</Label>
            <Input id="to" name="to" type="date" required defaultValue={year.to} />
          </div>
          <Button type="submit" variant="gold">Download Excel</Button>
        </form>
      </Panel>

      <Panel className="mt-6" title="Full backup" hint="A zip of the whole database with your documents, receipts and payment slips. It leaves out passwords, and product photos and videos.">
        <form data-download action="/admin/backup/download"><Button type="submit" variant="gold">Download backup</Button></form>
        <p className="mt-3 text-sm text-charcoal/75">{last ? `Last downloaded by ${last.byName} on ${last.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Colombo" })}.` : "Never downloaded yet."} Once a month is a good habit.</p>
        <p className="mt-2 text-sm text-charcoal/75">Keep it somewhere private: it holds your customers&apos; details and your accounts. A developer can load it back if it&apos;s ever needed. There&apos;s no restore button here.</p>
      </Panel>
    </div>
  );
}

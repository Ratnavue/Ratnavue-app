import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { DeleteDocument, DocumentDialog } from "@/components/admin/BusinessDocuments";
import { Badge } from "@/components/ui/Badge";
import { DOCUMENT_KINDS, DOCUMENT_KIND_KEYS, documentName, expiryStatus, type DocumentKind } from "@/lib/business-documents-shared";
import { ledgerDate, toDateInput, todayInColombo } from "@/lib/trade-shared";

const EXPIRY_STYLES = {
  expired: "border-red-200 bg-red-50 text-red-700",
  soon: "border-amber-200 bg-amber-50 text-amber-800",
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

export default async function BusinessDocumentsPage() {
  const today = todayInColombo();
  const order = (kind: string) => DOCUMENT_KIND_KEYS.indexOf(kind as DocumentKind);
  const docs = (await prisma.businessDocument.findMany({ orderBy: { createdAt: "asc" } })).sort((a, b) => order(a.kind) - order(b.kind));

  return (
    <div className="max-w-4xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Business Documents</h1>
          <p className="mt-1 max-w-prose text-sm text-charcoal/65">
            Your registration, licences and other legal papers. Only admins can see this page or open the files. Nothing here appears on the store.
          </p>
        </div>
        <DocumentDialog />
      </div>

      <ul className="mt-6 space-y-3">
        {docs.map((doc) => {
          const expiry = expiryStatus(doc.expiresOn, today);
          const kind = DOCUMENT_KINDS[doc.kind as DocumentKind] ?? doc.kind;
          const details = [
            ["Registered to", doc.holder],
            ["Number", doc.number],
            ["Issued by", doc.issuedBy],
            ["Issued", doc.issuedOn && ledgerDate(doc.issuedOn)],
            ["Valid until", doc.expiresOn && ledgerDate(doc.expiresOn)],
          ].filter(([, value]) => value);
          return (
            <li key={doc.id} className="rounded-xl border border-border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="font-serif text-xl text-charcoal [overflow-wrap:anywhere]">{documentName(doc)}</h2>
                {expiry && <Badge className={EXPIRY_STYLES[expiry.state]}>{expiry.label}</Badge>}
              </div>
              {doc.title && <p className="text-xs text-charcoal/65">{kind}</p>}
              {details.length > 0 && (
                <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                  {details.map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-charcoal/65">{label}</dt>
                      <dd className="text-charcoal [overflow-wrap:anywhere]">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {doc.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75 [overflow-wrap:anywhere]">{doc.note}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                {doc.fileKey ? (
                  <a href={`/admin/documents/${doc.id}/file`} target="_blank" rel="noreferrer" className="text-gold-deep underline [overflow-wrap:anywhere]">
                    {`Open ${doc.fileName ?? "file"}`}
                  </a>
                ) : (
                  <span className="text-charcoal/65">No file attached</span>
                )}
                <DocumentDialog
                  initial={{
                    id: doc.id,
                    kind: doc.kind,
                    title: doc.title,
                    holder: doc.holder,
                    number: doc.number,
                    issuedBy: doc.issuedBy,
                    issuedOn: doc.issuedOn && toDateInput(doc.issuedOn),
                    expiresOn: doc.expiresOn && toDateInput(doc.expiresOn),
                    note: doc.note,
                    fileName: doc.fileKey ? (doc.fileName ?? "file") : null,
                  }}
                />
                <DeleteDocument id={doc.id} name={documentName(doc)} />
              </div>
            </li>
          );
        })}
        {docs.length === 0 && <li className="rounded-xl border border-dashed border-border-subtle px-5 py-10 text-center text-sm text-charcoal/65">No documents yet. Add the ones you want to keep here, with or without a scan.</li>}
      </ul>
    </div>
  );
}

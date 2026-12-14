"use client";

import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { createMakingExpenseAction, deleteArtisanAction, linkPiecesAction, saveArtisanAction, searchJewelryForExpense, setExpenseArtisanAction, setSplitAction, unlinkPieceAction } from "@/actions/making-costs";
import { deleteExpenseAction } from "@/actions/trade";
import { AttachedFile, FileInput, useFileSave } from "@/components/admin/ledger/Files";
import { EditExpenseButton } from "@/components/admin/ledger/Expenses";
import { DeleteButton, ExpenseTypeInput, ExpenseTypeOptions, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { ARTISAN_ROLES, linkParts, splitProblem, type MakingExpenseRow, type Option } from "@/lib/making-costs-shared";
import { ledgerMoney } from "@/lib/trade-shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";


// ---------- Makers ----------

export interface ArtisanInitial {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
}

export function ArtisanDialog({ initial }: { initial?: ArtisanInitial }) {
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? "Edit" : "Add a maker"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit maker" : "Add a maker or designer"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveArtisanAction(initial?.id ?? null, v), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor="art-name">Name</Label>
            <Input id="art-name" name="name" required maxLength={200} defaultValue={initial?.name} />
          </div>
          <div>
            <Label htmlFor="art-role">What they do (optional)</Label>
            <Input id="art-role" name="role" maxLength={80} list="artisan-roles" autoComplete="off" defaultValue={initial?.role ?? ""} placeholder="E.g. CAD designer" />
            <datalist id="artisan-roles">{ARTISAN_ROLES.map((r) => <option key={r} value={r} />)}</datalist>
          </div>
          <div>
            <Label htmlFor="art-phone">Phone (optional)</Label>
            <Input id="art-phone" name="phone" maxLength={50} defaultValue={initial?.phone ?? ""} />
          </div>
          <div>
            <Label htmlFor="art-email">Email (optional)</Label>
            <Input id="art-email" name="email" type="email" defaultValue={initial?.email ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="art-address">Address (optional)</Label>
            <Input id="art-address" name="address" maxLength={500} defaultValue={initial?.address ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="art-note">Note (optional)</Label>
            <Textarea id="art-note" name="note" maxLength={2000} defaultValue={initial?.note ?? ""} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteArtisan({ id, name }: { id: string; name: string }) {
  return <DeleteButton action={() => deleteArtisanAction(id)} message={`Delete ${name}? They go to the recycle bin.`} label="Delete maker" />;
}

// ---------- Choosing pieces ----------

/** Finds jewelry pieces by name or item number and collects them. */
export function PiecePicker({ chosen, onChange, exclude = [] }: { chosen: Option[]; onChange: (pieces: Option[]) => void; exclude?: readonly string[] }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Option[] | null>(null);
  const [searching, startSearch] = useBusyTransition();
  const taken = new Set([...exclude, ...chosen.map((c) => c.id)]);
  const find = () => startSearch(async () => setResults(await searchJewelryForExpense(query)));

  return (
    <div>
      {chosen.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {chosen.map((p) => (
            <li key={p.id} className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface py-1 pl-3 pr-1 text-xs text-charcoal">
              {p.label}
              <button type="button" aria-label={`Remove ${p.label}`} onClick={() => onChange(chosen.filter((c) => c.id !== p.id))} className="rounded-full p-1 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700">
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          aria-label="Find a jewelry piece"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Inside another form: Enter searches rather than submitting it.
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (query.trim()) find();
          }}
          placeholder="Piece name or number, e.g. J-000123"
        />
        <Button type="button" size="sm" variant="outline" disabled={searching || !query.trim()} onClick={find}>{searching ? "..." : "Find"}</Button>
      </div>
      {results && (
        <ul className="mt-2 max-h-56 divide-y divide-border-subtle overflow-y-auto rounded-lg border border-border-subtle">
          {results.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-charcoal">
              <span className="min-w-0 [overflow-wrap:anywhere]">{r.label}</span>
              {taken.has(r.id) ? (
                <span className="shrink-0 text-xs text-charcoal/50">Added</span>
              ) : (
                <button type="button" className="shrink-0 text-xs text-gold-deep underline" onClick={() => onChange([...chosen, r])}>Add</button>
              )}
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/60">No pieces match.</li>}
        </ul>
      )}
    </div>
  );
}

// ---------- Splitting an expense ----------

type Amounts = Record<string, string>;

/** Typed amounts as the set parts: blank is null (shares the rest). */
const setParts = (pieces: readonly Option[], amounts: Amounts) => pieces.map((p) => (amounts[p.id]?.trim() ? Number(amounts[p.id]) : null));

/** An amount per piece, blank to share what's left equally, with each
 * piece's part worked out as it's typed. */
function SplitRows({ total, currency, pieces, amounts, onChange }: { total: number; currency: string; pieces: Option[]; amounts: Amounts; onChange: (amounts: Amounts) => void }) {
  const set = setParts(pieces, amounts);
  const parts = linkParts(total, set);
  const problem = total > 0 ? splitProblem(total, set, currency) : null;
  return (
    <div className="rounded-lg border border-border-subtle bg-surface p-3">
      <ul className="space-y-2">
        {pieces.map((p, i) => (
          <li key={p.id} className="grid grid-cols-[1fr_8rem] items-center gap-2 text-sm sm:grid-cols-[1fr_8rem_8rem]">
            <span className="min-w-0 text-charcoal [overflow-wrap:anywhere]">{p.label}</span>
            <Input aria-label={`Amount for ${p.label}`} type="number" min="0" step="0.01" value={amounts[p.id] ?? ""} onChange={(e) => onChange({ ...amounts, [p.id]: e.target.value })} placeholder="Shares the rest" />
            <span className="col-span-2 text-xs tabular-nums text-charcoal/65 sm:col-span-1 sm:text-right">{set[i] === null ? `gets ${ledgerMoney(parts[i], currency)}` : "set"}</span>
          </li>
        ))}
      </ul>
      <p className={problem ? "mt-2 text-xs text-red-700" : "mt-2 text-xs text-charcoal/65"}>{problem ?? "Leave a piece blank to share what the others leave, equally."}</p>
    </div>
  );
}

// ---------- Recording a making expense ----------

/** A making expense. With `piece`, it's for that piece alone (casting,
 * polishing...); otherwise any pieces can be chosen, or none yet. */
export function MakingExpenseForm({ types, today, artisans, piece, defaultArtisanId = "" }: { types: string[]; today: string; artisans: Option[]; piece?: Option & { currency: "LKR" | "USD" }; defaultArtisanId?: string }) {
  const { setFile, progress, saveWithFile } = useFileSave();
  const { run, error, pending } = useLedgerAction();
  const [formKey, setFormKey] = useState(0);
  const [pieces, setPieces] = useState<Option[]>([]);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<string>(piece?.currency ?? "LKR");
  const [splitting, setSplitting] = useState(false);
  const [amounts, setAmounts] = useState<Amounts>({});
  const count = piece ? 1 : pieces.length;
  const custom = splitting && count > 1;

  return (
    <form
      key={formKey}
      className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        const jewelryIds = piece ? [piece.id] : pieces.map((p) => p.id);
        const split = custom ? Object.fromEntries(pieces.map((p) => [p.id, amounts[p.id] ?? ""])) : {};
        run(() => saveWithFile((file) => createMakingExpenseAction({ ...v, amount, currency, jewelryIds, amounts: split, file })), () => {
          setFile(null);
          setPieces([]);
          setAmounts({});
          setSplitting(false);
          setAmount("");
          setFormKey((k) => k + 1);
        });
      }}
    >
      <ExpenseTypeOptions types={types} />
      <div>
        <Label htmlFor="making-category">Type</Label>
        <ExpenseTypeInput id="making-category" name="category" required placeholder={piece ? "E.g. Casting" : "E.g. CAD design"} />
      </div>
      <div>
        <Label htmlFor="making-amount">{piece ? "Amount" : "Total amount"}</Label>
        <Input id="making-amount" name="amount" type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="making-currency">Currency</Label>
        <Select id="making-currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="LKR">LKR</option>
          <option value="USD">USD</option>
        </Select>
      </div>
      <div>
        <Label htmlFor="making-date">Date</Label>
        <Input id="making-date" name="spentAt" type="date" required defaultValue={today} />
      </div>
      <div className="col-span-2">
        <Label htmlFor="making-artisan">Paid to (optional)</Label>
        <Select id="making-artisan" name="artisanId" defaultValue={defaultArtisanId} placeholder="Choose a maker or designer">
          <option value="">No one in particular</option>
          {artisans.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </Select>
      </div>
      <div className="col-span-2">
        <Label htmlFor="making-note">Note (optional)</Label>
        <Input id="making-note" name="note" maxLength={500} />
      </div>
      {!piece && (
        <div className="col-span-2 sm:col-span-4">
          <Label>Pieces it was for (optional)</Label>
          <PiecePicker chosen={pieces} onChange={setPieces} />
          {count > 1 && (
            <div className="mt-3 flex flex-wrap gap-2 text-xs" role="group" aria-label="How it's split">
              {([[false, "Split equally"], [true, "Set an amount per piece"]] as const).map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={splitting === value}
                  onClick={() => setSplitting(value)}
                  className={splitting === value ? "rounded-full border border-charcoal bg-night px-3 py-1 text-cream" : "rounded-full border border-border-subtle px-3 py-1 text-charcoal/75"}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {custom ? (
            <div className="mt-2"><SplitRows total={Number(amount) || 0} currency={currency} pieces={pieces} amounts={amounts} onChange={setAmounts} /></div>
          ) : (
            <FieldHint>
              {count === 0
                ? "Leave empty if they're not listed yet: you can link pieces later. The total is shared between the pieces linked."
                : count === 1
                  ? "All of it goes on this piece's cost price. Link more pieces later and it's shared between them."
                  : `Shared equally: ${ledgerMoney(linkParts(Number(amount) || 0, pieces.map(() => null))[0], currency)} goes on each of these ${count} pieces' cost price. Link more later and each part gets smaller.`}
            </FieldHint>
          )}
        </div>
      )}
      <div className="col-span-2"><FileInput id="making-file" label="Photo of the slip or receipt (optional)" onChange={setFile} /></div>
      <div className="col-span-2">
        <Button type="submit" size="sm" variant="gold" disabled={pending}>{progress ?? (pending ? "Adding..." : "Add expense")}</Button>
      </div>
      <FieldError className="col-span-2 sm:col-span-4">{error ?? undefined}</FieldError>
    </form>
  );
}

// ---------- Listing making expenses ----------

/** Each expense with the pieces sharing it and each one's part. */
export function MakingExpenseList({ expenses, artisans, types = [], empty = "No making expenses yet.", showArtisan = true }: { expenses: MakingExpenseRow[]; artisans: Option[]; types?: string[]; empty?: string; showArtisan?: boolean }) {
  if (expenses.length === 0) return <p className="text-sm text-charcoal/60">{empty}</p>;
  return (
    <ul className="divide-y divide-border-subtle">
      {expenses.map((x) => <MakingExpenseItem key={x.id} expense={x} artisans={artisans} types={types} showArtisan={showArtisan} />)}
    </ul>
  );
}

function MakingExpenseItem({ expense: x, artisans, types, showArtisan }: { expense: MakingExpenseRow; artisans: Option[]; types: string[]; showArtisan: boolean }) {
  const [linking, setLinking] = useState(false);
  const [splitting, setSplitting] = useState(false);
  // Every part set, and they no longer add up (a piece with a set part was
  // taken off): the rest is on no piece.
  const left = x.pieces.length > 0 ? Math.round((x.amount - x.pieces.reduce((n, p) => n + p.part, 0)) * 100) / 100 : 0;
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="text-charcoal">{x.category}</span>
        <span className="min-w-0 flex-1 basis-32 text-xs text-charcoal/60">
          {x.date}
          {showArtisan && x.artisan && <> · <Link href={`/admin/makers/${x.artisan.id}`} className="text-gold-deep underline">{x.artisan.label}</Link></>}
          {x.note && ` · ${x.note}`}
        </span>
        <span className="tabular-nums text-charcoal">{ledgerMoney(x.amount, x.currency)}</span>
        <AttachedFile kind="expense" id={x.id} hasFile={x.hasFile} />
        <EditExpenseButton expense={x.edit} types={types} artisans={artisans} />
        <DeleteButton action={() => deleteExpenseAction(x.id)} message={`Delete this ${x.category} expense of ${ledgerMoney(x.amount, x.currency)}? The pieces it's shared with lose their part of it. You can restore it from the recycle bin for 30 days.`} />
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {x.pieces.length === 0 ? (
          <span className="text-xs text-amber-800">Not linked to a piece yet</span>
        ) : (
          x.pieces.map((p) => <LinkedPiece key={p.id} expenseId={x.id} piece={p} part={`${ledgerMoney(p.part, x.currency)}${p.amount === null ? "" : " set"}`} />)
        )}
        <button type="button" className="text-xs text-gold-deep underline" onClick={() => setLinking(true)}>{x.pieces.length === 0 ? "Link pieces" : "Link more"}</button>
        {x.pieces.length > 1 && <button type="button" className="text-xs text-gold-deep underline" onClick={() => setSplitting(true)}>Edit split</button>}
        {left > 0.005 && <span className="text-xs text-amber-800">{`${ledgerMoney(left, x.currency)} isn't on any piece: edit the split`}</span>}
        {!showArtisan || x.artisan ? null : <ArtisanSetter expenseId={x.id} artisans={artisans} />}
      </div>
      <LinkPiecesDialog open={linking} onClose={() => setLinking(false)} expense={x} />
      {splitting && <SplitDialog onClose={() => setSplitting(false)} expense={x} />}
    </li>
  );
}

function LinkedPiece({ expenseId, piece, part }: { expenseId: string; piece: Option; part: string }) {
  const { run, pending } = useLedgerAction();
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface py-0.5 pl-2.5 pr-1 text-xs text-charcoal">
      <Link href={`/admin/jewelry/${piece.id}`} className="hover:text-gold-deep">{piece.label}</Link>
      <span className="tabular-nums text-charcoal/60">{part}</span>
      <button type="button" disabled={pending} aria-label={`Take ${piece.label} off this expense`} onClick={() => run(() => unlinkPieceAction(expenseId, piece.id))} className="rounded-full p-1 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700 disabled:opacity-50">
        <X size={12} />
      </button>
    </span>
  );
}

function LinkPiecesDialog({ open, onClose, expense }: { open: boolean; onClose: () => void; expense: MakingExpenseRow }) {
  const [pieces, setPieces] = useState<Option[]>([]);
  const { run, error, pending } = useLedgerAction();
  const after = linkParts(expense.amount, [...expense.pieces.map((p) => p.amount), ...pieces.map(() => null)]);
  const allSet = expense.pieces.length > 0 && expense.pieces.every((p) => p.amount !== null);
  return (
    <Modal open={open} onClose={onClose} title={`Link pieces to ${expense.category}`}>
      <p className="mb-3 text-sm text-charcoal/75">
        {ledgerMoney(expense.amount, expense.currency)}.
        {pieces.length > 0 && (allSet
          ? " Every piece's part is set already, so new pieces get nothing until you edit the split."
          : ` Each new piece gets ${ledgerMoney(after[after.length - 1], expense.currency)}${expense.pieces.some((p) => p.amount !== null) ? ", sharing what the set parts leave" : ", and so does every piece already on it"}.`)}
      </p>
      <PiecePicker chosen={pieces} onChange={setPieces} exclude={expense.pieces.map((p) => p.id)} />
      <FieldError>{error ?? undefined}</FieldError>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button
          type="button"
          variant="gold"
          disabled={pending || pieces.length === 0}
          onClick={() =>
            run(() => linkPiecesAction(expense.id, pieces.map((p) => p.id)), () => {
              setPieces([]);
              onClose();
            })
          }
        >
          {pending ? "Linking..." : "Link"}
        </Button>
      </div>
    </Modal>
  );
}

function SplitDialog({ onClose, expense }: { onClose: () => void; expense: MakingExpenseRow }) {
  const [amounts, setAmounts] = useState<Amounts>(() => Object.fromEntries(expense.pieces.map((p) => [p.id, p.amount === null ? "" : String(p.amount)])));
  const { run, error, pending } = useLedgerAction();
  return (
    <Modal open onClose={onClose} title={`Split ${expense.category}, ${ledgerMoney(expense.amount, expense.currency)}`}>
      <SplitRows total={expense.amount} currency={expense.currency} pieces={expense.pieces} amounts={amounts} onChange={setAmounts} />
      <FieldError>{error ?? undefined}</FieldError>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setAmounts({})}>Split equally</Button>
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="button" variant="gold" disabled={pending} onClick={() => run(() => setSplitAction(expense.id, amounts), onClose)}>{pending ? "Saving..." : "Save split"}</Button>
      </div>
    </Modal>
  );
}

function ArtisanSetter({ expenseId, artisans }: { expenseId: string; artisans: Option[] }) {
  const { run, error, pending } = useLedgerAction();
  if (artisans.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-2">
      <Select aria-label="Paid to" value="" disabled={pending} placeholder="Set who was paid" className="py-1 text-xs" onChange={(e) => e.target.value && run(() => setExpenseArtisanAction(expenseId, e.target.value))}>
        {artisans.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
      </Select>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}

/** On a piece's page: share one of the recent making expenses with it. */
export function LinkExistingExpense({ jewelryId, expenses }: { jewelryId: string; expenses: Option[] }) {
  const [expenseId, setExpenseId] = useState("");
  const { run, error, pending } = useLedgerAction();
  if (expenses.length === 0) return null;
  return (
    <div>
      <p className="mb-2 text-sm text-charcoal/75">Or share an expense already recorded, like a CAD design for several pieces:</p>
      <div className="flex gap-2">
        <Select aria-label="Expense to share" value={expenseId} onChange={(e) => setExpenseId(e.target.value)} placeholder="Choose an expense">
          {expenses.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </Select>
        <Button type="button" size="sm" variant="outline" disabled={pending || !expenseId} onClick={() => run(() => linkPiecesAction(expenseId, [jewelryId]), () => setExpenseId(""))}>Link</Button>
      </div>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}

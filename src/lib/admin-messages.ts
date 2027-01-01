/**
 * The English messages admin actions send back (errors and "done" notes),
 * matched to keys under admin.messages so the admin can read them in their
 * own language. The actions and the rules behind them keep writing plain
 * English; this turns that text into the admin's language on screen.
 *
 * Each template is the exact English with {placeholders} for the parts
 * that vary (an order number, an amount, an item's name). A message can be
 * several sentences, each its own template ("Moved to RV-1. Paid in full.");
 * every one has to match, or the English is shown as it is.
 *
 * admin-messages.test.ts checks the English catalog holds these same
 * templates.
 */
export const ADMIN_MESSAGE_TEMPLATES = {
  orderNotFound: "Order not found.",
  onlyWireMarkPaid: "Only bank-transfer orders can be marked paid by hand.",
  notAwaitingPayment: "This order isn't awaiting payment.",
  noShippingDetails: "The customer hasn't added shipping details for this order yet.",
  depositFailed: "Couldn't confirm the deposit.",
  collectFailed: "Couldn't record this order as collected.",
  checkDetails: "Check the details you entered.",
  agentSaveFailed: "Couldn't save delivery-agent details.",
  invalidShipping: "Invalid shipping details.",
  shipFailed: "Couldn't mark this order shipped.",
  handOverFailed: "Couldn't mark this order handed over.",
  handOverPaidOnly: "Only a paid order can be marked handed over.",
  handOverCod: "A cash-on-delivery order is completed by recording the cash collected.",
  shipAtMost50: "Ship at most 50 orders at a time.",
  reasonRequired: "A reason is required.",
  reasonTooLong: "Reason is limited to 1000 characters.",
  revertFailed: "Couldn't revert this order.",
  notShippedYet: "This order isn't marked shipped yet.",
  codOnlyDeposit: "Only a cash-on-delivery order can have a deposit confirmed.",
  noDepositRequired: "This order doesn't require a deposit.",
  codOnlyCollect: "Only a cash-on-delivery order is collected this way.",
  deliveredFailed: "Payment was recorded, but marking delivered failed — try again.",
  codOnlyAgent: "Only a cash-on-delivery order has delivery-agent details.",
  shipBeforeAgent: "Ship this order before adding delivery-agent details.",
  onlyPaidRevert: "Only a paid order can be reverted to unpaid.",
  enterCarrier: "Enter a carrier",
  enterTracking: "Enter a tracking number",
  enterWebAddress: "Enter a web address starting with https://",
  checkPayment: "Check the payment details.",
  futureDate: "The date received can't be in the future.",
  enterMoveTarget: "Enter the order number to move it to.",
  chooseStatus: "Choose a status.",
  cancelledNoPayments: "This order is cancelled — it can't take payments.",
  amountAboveZero: "Enter an amount above zero.",
  alreadyPaid: "This order is already paid in full.",
  moreThanOwed: "That's more than the {amount} still owed.",
  recordedOwed: "Recorded — {amount} still owed.",
  paymentNotFound: "Payment not found.",
  noOrder: "No order {order}.",
  sameOrder: "That's the order it's already on.",
  currencyMismatch: "{order} is in {target}, this payment is in {source}.",
  targetCancelled: "{order} is cancelled.",
  targetOwesLess: "{order} only owes {owed} — this payment is {amount}.",
  moved: "Moved to {order}.",
  sourceOwing: "{order} now has {amount} owing — change its status if needed.",
  deletedOwing: "Deleted — {amount} now owing.",
  deleted: "Deleted.",
  statusChangeImpossible: "That change isn't possible from this order's current status.",
  markedPaidAgain: "Marked paid again.",
  soldElsewhere: "{item} has since been sold elsewhere.",
  markedPaid: "Marked paid.",
  revertedMoveHint: "Reverted to unpaid. Move or delete its payments if the money didn't land.",
  stillHasPayments: "It still has {amount} in payments — move or delete them first.",
  cancelFailed: "This order couldn't be cancelled.",
  cancelledBackOnSale: "Cancelled — its items are back on sale.",
  paidWaitingShipping: "Paid in full — it will be marked paid once the customer adds shipping details.",
  paidButSold: "Paid in full, but {item} has since been sold elsewhere — the order was left as it is.",
  paidMarked: "Paid in full — the order is now marked paid.",
  paidAgain: "Paid in full again — the order is back to paid.",
  paidInFull: "Paid in full.",
  checkForm: "Check the form and try again.",
  attachReceipt: "Attach a receipt file for a bank-transfer sale.",
  uploadFailed: "Couldn't upload the receipt.",
  addItem: "Add at least one item.",
  addItemShort: "Add at least one item",
  checkPrices: "Check the price on every item.",
  customerNotFound: "Customer not found.",
  gemNotFound: "One of the selected gemstones could not be found.",
  jewelryNotFound: "One of the selected jewelry pieces could not be found.",
  variantNotFound: "That variant could not be found.",
  noLongerAvailable: "{item} is no longer available.",
  lineNeedsItem: "Every line needs a gemstone or jewelry item.",
  paidMoreThanTotal: "The amount paid can't be more than the total.",
  wireNeedsBoth: "A bank-transfer payment needs both a payment reference and a receipt file.",
  justTaken: "One of the selected items was just taken elsewhere — refresh and try again.",
  checkEmail: "Check the email address.",
  checkPhone: "Check the phone number.",
  checkWhatsapp: "Check the WhatsApp number.",
  negativePaid: "The amount paid can't be negative.",
  selectCustomer: "Look up and select a customer, or choose walk-in.",
  refundNotFound: "Refund request not found.",
  alreadyResolved: "This request has already been resolved.",
  enterPartial: "Enter a partial refund amount.",
  checkRate: "Check the exchange rate.",
  notDollarOrder: "That isn't a dollar order.",
  invalidStatus: "Invalid status.",
  quoteNotFound: "Quote not found.",
  quotePriceFirst: "Set a price before marking this quote as Quoted or Accepted.",
  sourcingNotFound: "Sourcing request not found.",
  sourcingPriceFirst: "Set a price before marking this request as Quoted or Accepted.",
  selectMineral: "Select a mineral.",
  selectMineralShort: "Select a mineral",
  selectCut: "Select a cut",
  selectClarity: "Select a clarity grade",
  selectTreatment: "Select a treatment",
  selectOrigin: "Select an origin",
  checkItem: "Check the item details.",
  catalogGemNotFound: "Gemstone not found.",
  pieceNotFound: "Jewelry piece not found.",
  variantGone: "Variant not found.",
  productNotFound: "Product not found.",
  noFile: "No file provided.",
  missingProduct: "Missing product reference.",
  mediaNotFound: "Media not found.",
  unknownStatus: "Unknown status.",
  nothingSelected: "Nothing selected.",
  linkNotFound: "Link not found.",
  provideGemOrDesc: "Provide a gemstone or a description.",
  gemHasHistory: "This gemstone has order, quote, or auction history and can't be deleted — unpublish it instead.",
  pieceHasHistory: "This piece has order, quote, or auction history and can't be deleted — unpublish it instead.",
  variantHasHistory: "This variant has order history and can't be deleted — set its units on sale to 0 instead.",
  galleryChanged: "The gallery changed while you were arranging it — reload and try again.",
  uploadFailedShort: "Upload failed.",
  uploadNotStarted: "Could not start the upload.",
  invalidGem: "Invalid gemstone data.",
  invalidJewelry: "Invalid jewelry data.",
  invalidVariant: "Invalid variant data.",
  lkNeedsPrice: "A Sri Lanka listing needs a retail price in LKR.",
  tierOrQuote: "Choose a weight tier or Quote Shipping, not both.",
  singleStoneMax: "A single stone can't be over 500 ct.",
  enterPerCarat: "Enter the price per carat.",
  specialLower: "The special lot price has to be lower than the full price ({amount}).",
  lotMinStones: "A lot has at least 2 stones.",
  wholeStones: "The number of stones must be a whole number.",
  unitsNegative: "Units can't be negative.",
  socialUrl: "Enter the post's web address, e.g. https://instagram.com/p/…",
  socialKind: "Pick what kind of link this is.",
  socialProfile: "That profile isn't one of this store's.",
  unsupportedMedia: "Unsupported file type. Please upload a JPEG/PNG/WEBP image or an MP4/WEBM video.",
  unsupportedMediaMov: "Unsupported file type. Please upload a JPEG/PNG/WEBP image or an MP4/WEBM/MOV video.",
  unsupportedCert: "Unsupported file type. Please upload a PDF, JPEG, PNG, or WEBP certificate.",
  fileEmpty: "That file is empty.",
  theFileEmpty: "The file is empty.",
  maxFileSize: "Files here can be at most {size}MB.",
  badVideo: "That file doesn't look like a valid video — please check it isn't corrupted and try again.",
  tooDetailed: "This image is too detailed to store under 4MB — please try a different photo.",
  stillTooLarge: "That image is still too large after compression.",
  videoMax: "Videos can be at most {size}MB — trim or compress it and try again.",
  invalidUpload: "Invalid upload reference.",
  uploadIncomplete: "The upload didn't complete — please try again.",
  videoTooLarge: "Video is too large.",
  imageTooLarge: "Image is too large.",
  badGlb: "That doesn't look like a valid .glb (glTF binary) 3D model file.",
  emailTaken: "An account with this email already exists.",
  chooseStores: "Choose which store(s) they can manage.",
  areaRequired: "Switch on at least one area.",
  areaRequiredShort: "Switch on at least one area",
  userNotFound: "User not found.",
  authenticatorOwn: "Turn off your own authenticator from your account's security page.",
  authenticatorNone: "This account has no authenticator app set up.",
  alreadyStaff: "This person is already staff — change their access from the list below.",
  cantBeStaff: "This account can't be made staff.",
  notStaff: "Not a staff account.",
  cantDisableSelf: "You can't disable your own account.",
  adminCantDisable: "An admin account can't be disabled.",
  chooseFutureDate: "Choose a date in the future.",
  wholesaleNotFound: "Wholesale application not found.",
  enterFullName: "Please enter a full name",
  enterValidEmail: "Enter a valid email address",
  passwordMin: "Password must be at least 8 characters",
  businessNameRequired: "Business name is required",
  businessRegRequired: "Business registration number is required",
  customerHasSales: "This customer has sales recorded, so they can't be deleted.",
  accountNotFound: "That account couldn't be found.",
  // Business ledger
  expenseSaleOrLot: "An expense belongs to a sale or a lot, not both.",
  checkQuantities: "Check the quantities.",
  chooseFile: "Choose a file.",
  choosePieceNotLinked: "Choose a piece it isn't linked to yet.",
  chooseStonesHowMany: "Choose the stones and enter how many.",
  chooseWhatGoesOut: "Choose what is going out.",
  chooseWhyOut: "Choose why they're out.",
  enterQuantity: "Enter a quantity.",
  enterHowMany: "Enter how many.",
  enterMoneyOrStones: "Enter the money or the stones you received.",
  enterTaxPeriod: "Enter the period this tax payment was for.",
  pieceDeleted: "One of the pieces chosen has been deleted.",
  onlyGeneralShared: "Only general or making expenses can be shared with pieces, not one on a sale, a lot or a tax payment.",
  lotCurrencyFixed: "Payments are recorded in the lot's currency, so it can't change.",
  saleCurrencyFixed: "Payments or returns are recorded in the sale's currency, so it can't change.",
  removeThoseFirst: "Remove those first.",
  pickGroup: "Pick a group for it.",
  returnsExceed: "Returns on this sale come to more than that.",
  removeReturnFirst: "Remove the return first.",
  saleNotFound: "Sale not found.",
  unitSwitchInUse: "Some of these are already in use, so they can't switch between pieces and carats.",
  someInUse: "Some of these are already in use.",
  takeOutOfListings: "Take them out of the listings or sales first.",
  someOut: "Some of these are out with someone.",
  markBackFirst: "Mark them as back first.",
  costTypeExists: "That cost type already exists.",
  costTypeGone: "That cost type no longer exists.",
  customerGone: "That customer no longer exists.",
  expenseDeleted: "That expense was deleted.",
  alreadyBack: "That is already marked as back.",
  itemGone: "That item no longer exists.",
  lotGone: "That lot no longer exists.",
  lotOrItemGone: "That lot or item no longer exists.",
  makerGone: "That maker no longer exists.",
  makerAlreadyDeleted: "That maker was already deleted.",
  makerDeleted: "That maker was deleted.",
  paymentAlreadyDeleted: "That payment was already deleted.",
  pieceAlreadyOff: "That piece was already taken off this expense.",
  recordDeleted: "That record was deleted.",
  saleOrLotGone: "That sale, lot or expense no longer exists.",
  expenseOnDeal: "An expense on a sale or a lot is paid with that deal.",
  taxPaidWhenRecorded: "A tax payment is paid when it's recorded.",
  expenseAlreadyInParts: "This expense is already being paid in parts. Record a payment instead.",
  moreThanExpense: "That's more than the expense.",
  expenseCurrencyLocked: "Payments are already recorded in its currency, so that can't change.",
  expenseBelowPaid: "{amount} is already paid, so the amount can't be less than that.",
  supplierGone: "That supplier no longer exists.",
  supplierAlreadyDeleted: "That supplier was already deleted.",
  supplierDeleted: "That supplier was deleted.",
  alreadyDeleted: "That was already deleted.",
  wasDeleted: "That was deleted.",
  beforeSent: "That's before they were sent.",
  notInBin: "That's no longer in the recycle bin.",
  notInLot: "That's no longer part of this lot.",
  paidOverPrice: "The amount paid now is more than the price.",
  itemCostsOverLot: "The costs given to the items add up to more than the lot's amount.",
  lotInUse: "This lot has listings, sales or expenses, or stones out with someone.",
  makerHasExpenses: "This maker has expenses recorded, so they can't be deleted.",
  supplierHasLots: "This supplier has lots recorded, so they can't be deleted.",
  receivedNotSold: "Those stones were received on this sale, so they can't also be what was sold.",
  logoImage: "Use an image for the logo.",
  receivedLotInUse: "\"{name}\", received on this sale, already has listings, sales or expenses, or is out with someone.",
  cantBeFewer: "{quantity} of these are already in use, so there can't be fewer.",
  editSplitFirst: "Edit the split first.",
  maxPieces: "An expense can be shared by at most {max} pieces.",
  splitOver: "The amounts set add up to {set}, more than the total of {total}.",
  splitUnder: "The amounts add up to {set}, not the total of {total}.",
  leaveOneEmpty: "Leave one empty to take what's left.",
  wholePieces: "\"{name}\" is counted in pieces, so use a whole number.",
  onlyLeft: "Only {quantity} of \"{name}\" left.",
  checkCostBreakdown: "Check the cost breakdown: every line needs a name and an amount.",
  useDocumentFile: "Use a PDF, JPEG, PNG or WEBP file.",
  fileTooBig: "Files can be at most 20MB.",
  uploadFailedRetry: "The upload failed. Please try again.",
} as const;

export type AdminMessageKey = keyof typeof ADMIN_MESSAGE_TEMPLATES;

interface Rule {
  key: AdminMessageKey;
  re: RegExp;
  names: string[];
}

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Anchored at the start, and each match must end where a sentence does
// (at a space or the end), so "Add at least one item" can't eat the start
// of a longer sentence. Longest templates first, so the most specific wins.
const RULES: Rule[] = (Object.entries(ADMIN_MESSAGE_TEMPLATES) as [AdminMessageKey, string][])
  .sort((a, b) => b[1].length - a[1].length)
  .map(([key, template]) => {
    const names: string[] = [];
    const source = template
      .split(/(\{\w+\})/)
      .map((part) => {
        const name = /^\{(\w+)\}$/.exec(part)?.[1];
        if (!name) return escape(part);
        names.push(name);
        // A varying part never runs across a sentence break (". "), so a
        // template that starts with one can't swallow the sentences before it.
        return "((?:(?!\\.\\s).)+?)";
      })
      .join("");
    return { key, names, re: new RegExp(`^${source}(?=\\s|$)`) };
  });

/** The message's sentences as keys and values, or null when any part isn't one we know. */
export function matchAdminMessage(text: string): { key: AdminMessageKey; values: Record<string, string> }[] | null {
  const parts: { key: AdminMessageKey; values: Record<string, string> }[] = [];
  let rest = text.trim();
  while (rest) {
    const hit = RULES.map((rule) => ({ rule, m: rule.re.exec(rest) })).find((x) => x.m);
    if (!hit?.m) return null;
    parts.push({ key: hit.rule.key, values: Object.fromEntries(hit.rule.names.map((n, i) => [n, hit.m![i + 1]])) });
    rest = rest.slice(hit.m[0].length).trim();
  }
  return parts.length ? parts : null;
}

/** Puts a message into the admin's language, or leaves it as it is. */
export function translateAdminMessage(text: string, translate: (key: AdminMessageKey, values: Record<string, string>) => string | null): string {
  const parts = matchAdminMessage(text);
  if (!parts) return text;
  const out: string[] = [];
  for (const part of parts) {
    const words = translate(part.key, part.values);
    if (words == null) return text;
    out.push(words);
  }
  return out.join(" ");
}

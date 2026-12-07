// Stones that are with someone else — pure, safe for client components.

export const OUT_PURPOSES = { cutting: "Cutting or polishing", setting: "Setting in jewelry", lab: "Lab certificate", treatment: "Treatment", approval: "On approval with a buyer", broker: "With a broker to sell", repair: "Repair", other: "Other" } as const;
export type OutPurpose = keyof typeof OUT_PURPOSES;
export const OUT_PURPOSE_KEYS = Object.keys(OUT_PURPOSES) as OutPurpose[];
export const purposeLabel = (key: string) => OUT_PURPOSES[key as OutPurpose] ?? "Other";

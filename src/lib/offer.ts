// Our agency offer (product sheet, section 9). A working proposal, not data.
export const FEE = { setup: 0, monthly: 600, share: 0.1, shadowDays: 30, noticeDays: 30, months: 12 };
export const roi = (recovered: number, months = 1) => recovered / (FEE.monthly * months + FEE.share * recovered || 1);

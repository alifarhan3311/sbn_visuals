export const BUDGET_OPTIONS = [
  ['unsure', 'Not sure yet'], ['under-100k', 'Under PKR 100K'], ['100k-250k', 'PKR 100K to 250K'], ['250k-500k', 'PKR 250K to 500K'],
  ['500k-1m', 'PKR 500K to 1M'], ['over-1m', 'Over PKR 1M'],
] as const
export type BudgetRange = (typeof BUDGET_OPTIONS)[number][0]

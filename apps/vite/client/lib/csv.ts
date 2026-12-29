import { labelById } from "./labels"
import type { BankAccount } from "./plaid"
import { isIncome, labelOf, purchaseDate, type CategoryOverrides, type Txn } from "./transactions"

const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/

/** Text that a spreadsheet would run as a formula gets a leading apostrophe. Numbers are left alone. */
function cell(v: string | number) {
  let s = String(v)
  if (/^(\s*[=+\-@]|[\t\r])/.test(s) && !(typeof v === "number" || PLAIN_NUMBER.test(s))) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const toCsv = (rows: Array<Array<string | number>>) => rows.map((r) => r.map(cell).join(",")).join("\n")

/** Amounts are as the app shows them: positive is money out. */
export function transactionsCsv(txs: Txn[], overrides: CategoryOverrides, accounts: BankAccount[]): string {
  const names = new Map(accounts.map((a) => [a.account_id, a.mask ? `${a.name} ···${a.mask}` : a.name]))
  return toCsv([
    ["Date", "Merchant", "Category", "Amount", "Account", "Pending"],
    ...txs.map((t) => {
      const label = labelOf(t, overrides)
      return [
        isIncome(t) ? t.date : purchaseDate(t),
        t.merchant_name || t.name || "",
        label ? labelById(label).name : isIncome(t) ? "Income" : "Transfer",
        Number(t.amount).toFixed(2),
        names.get(t.account_id) ?? "",
        t.pending ? "Yes" : "No",
      ]
    }),
  ])
}

export function downloadCsv(filename: string, csv: string) {
  // The BOM makes Excel read it as UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

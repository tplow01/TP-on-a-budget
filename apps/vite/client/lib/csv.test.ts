import { describe, expect, it } from "vitest"
import { toCsv, transactionsCsv } from "./csv"
import type { Txn } from "./transactions"

describe("csv", () => {
  it("escapes commas, quotes and line breaks", () => {
    expect(toCsv([["a,b", 'say "hi"', "x\r\ny", -4]])).toBe('"a,b","say ""hi""","x\r\ny",-4')
  })
  it("defuses spreadsheet formulas in text", () => {
    expect(toCsv([["=1+1", "+1", "-2+3", "@x", "\tz", "-2.00"]])).toBe("'=1+1,'+1,'-2+3,'@x,'\tz,-2.00")
  })
  it("exports transactions with category and account", () => {
    const t: Txn = { transaction_id: "1", account_id: "a", date: "2026-12-03", authorized_date: "2026-12-01", name: "SQ *BLUE BOTTLE", merchant_name: "Blue Bottle", amount: 6.5, pfc_primary: "FOOD_AND_DRINK", pfc_detailed: "FOOD_AND_DRINK_COFFEE", pending: true }
    const pay: Txn = { ...t, transaction_id: "2", merchant_name: null, name: "ACME", amount: -100, pfc_primary: "INCOME", pfc_detailed: null, pending: false }
    const account = { account_id: "a", name: "Checking", mask: "1234" } as never
    expect(transactionsCsv([t, pay], {}, [account]).split("\n")).toEqual([
      "Date,Merchant,Category,Amount,Account,Pending",
      "2026-12-01,Blue Bottle,Coffee,6.50,Checking ···1234,Yes",
      "2026-12-03,ACME,Income,-100.00,Checking ···1234,No",
    ])
  })
})

import type { Txn } from "./transactions"

// Short all-caps brand tokens (CVS, AT&T) stay upper-case; "&" joins letters.
const BRAND_TOKEN = /^[A-Z]{1,4}(&[A-Z]{1,4})*$/
const SHORT_BRAND = /^[A-Z]{1,3}(&[A-Z]{1,4})*$/

function titleCase(s: string): string {
  const words = s.split(/\s+/)
  // A single short all-caps token is a brand (CVS). In a multi-word all-caps name only <=3-letter tokens are.
  const keep = words.length === 1 ? BRAND_TOKEN : SHORT_BRAND
  return s.replace(/\w\S*/g, (w) => (keep.test(w) ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()))
}

/** Card-processor prefixes that hide the real merchant: "SQ *", "TST*", "SP ", "PAYPAL *", "PP*", "GOOGLE *". */
const PROCESSOR_PREFIX = /^(?:sq\s*\*|tst\s*\*|sp\s+|paypal\s*\*|pp\s*\*|google\s*\*)\s*/i
const AMAZON = /^(?:amzn\s*mktp|amazon\.com|amazon\s*mktplace|amazon\s*prime|amzn)\b/i

/** Stable merchant label: merchant_name ?? name, processor prefixes and store numbers removed, title-cased. */
export function merchantKey(t: Pick<Txn, "merchant_name" | "name">): string {
  const raw = (t.merchant_name || t.name || "").trim()
  if (AMAZON.test(raw)) return "Amazon"
  const cleaned = raw
    .replace(PROCESSOR_PREFIX, "")
    .replace(/\s*#\s*\d+.*$/, "")
    .replace(/\s+\d+$/, "")
    .trim()
  return titleCase(cleaned || raw) || "Unknown"
}

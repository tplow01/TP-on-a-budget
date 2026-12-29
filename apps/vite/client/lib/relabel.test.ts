import { describe, expect, it } from "vitest"
import { changeSaved, dismissFailure, emptyRelabelState, planRelabel, relabelFailed, startRelabel, visibleLabels, type RelabelRequest, type RelabelState } from "./relabel"
import type { Txn } from "./transactions"

const tx = (o: Partial<Txn> = {}): Txn => ({
  transaction_id: "t1",
  account_id: "a",
  date: "2026-11-10",
  name: null,
  merchant_name: "Blue Bottle",
  amount: 6,
  pfc_primary: "FOOD_AND_DRINK",
  pfc_detailed: "FOOD_AND_DRINK_RESTAURANT",
  pending: false,
  ...o,
})
const one: RelabelRequest = { id: "t1", label: "coffee", applyToMerchant: false }
const all: RelabelRequest = { ...one, applyToMerchant: true }
const failure = (seq: number, req: RelabelRequest, partial = false) => ({ ...req, seq, merchant: "Blue Bottle", partial })
const start = (s: RelabelState, seq: number, req: RelabelRequest) => startRelabel(s, seq, req, planRelabel(tx(), req))

describe("planRelabel", () => {
  it("saves the rule before clearing the per-transaction answer", () => {
    expect(planRelabel(tx(), all).map((c) => c.kind)).toEqual(["rule", "txn"])
  })
  it("never rules a peer payment, which withRules would ignore", () => {
    const peer = tx({ merchant_name: "Sam", name: "Zelle payment to Sam", pfc_primary: "TRANSFER_OUT", pfc_detailed: null })
    expect(planRelabel(peer, all)).toEqual([{ kind: "txn", id: "t1", label: "coffee" }])
  })
})

describe("optimistic relabel", () => {
  it("shows the pick immediately without touching the server values", () => {
    const s = start(emptyRelabelState(), 1, one)
    expect(visibleLabels(s).perTxn).toEqual({ t1: "coffee" })
    expect(s.perTxn).toEqual({})
  })
  it("shows a merchant rule immediately and drops the old per-transaction answer", () => {
    const s = start({ ...emptyRelabelState(), perTxn: { t1: "groceries" } }, 1, all)
    expect(visibleLabels(s)).toEqual({ perTxn: {}, rules: { "Blue Bottle": "coffee" } })
  })
  it("keeps the pick once saved", () => {
    let s = start(emptyRelabelState(), 1, one)
    s = changeSaved(s, 1, s.pending[0].changes[0])
    expect(s.pending).toEqual([])
    expect(s.perTxn).toEqual({ t1: "coffee" })
  })
  it("rolls back on failure and records it", () => {
    let s = start({ ...emptyRelabelState(), perTxn: { t1: "groceries" } }, 1, all)
    s = relabelFailed(s, failure(1, all))
    expect(visibleLabels(s)).toEqual({ perTxn: { t1: "groceries" }, rules: {} })
    expect(s.failed).toHaveLength(1)
  })
  it("keeps a saved rule when only the second write fails", () => {
    let s = start({ ...emptyRelabelState(), perTxn: { t1: "groceries" } }, 1, all)
    s = changeSaved(s, 1, s.pending[0].changes[0])
    s = relabelFailed(s, failure(1, all, true))
    expect(visibleLabels(s)).toEqual({ perTxn: { t1: "groceries" }, rules: { "Blue Bottle": "coffee" } })
  })
  it("rolling back one pick leaves a later one in place", () => {
    let s = start(emptyRelabelState(), 1, one)
    s = start(s, 2, { ...one, id: "t2" })
    s = relabelFailed(s, failure(1, one))
    expect(visibleLabels(s).perTxn).toEqual({ t2: "coffee" })
  })
  it("does not offer to retry a pick that a newer one replaced", () => {
    let s = start(emptyRelabelState(), 1, one)
    s = start(s, 2, { ...one, label: "groceries" })
    s = relabelFailed(s, failure(1, one))
    expect(s.failed).toEqual([])
    expect(visibleLabels(s).perTxn).toEqual({ t1: "groceries" })
  })
  it("does not offer to retry a merchant rule that another charge has since replaced", () => {
    const later: RelabelRequest = { id: "t2", label: "groceries", applyToMerchant: true }
    const failedFirst = start(relabelFailed(start(emptyRelabelState(), 1, all), failure(1, all)), 2, later)
    expect(failedFirst.failed).toEqual([])
    const failedLast = relabelFailed(start(start(emptyRelabelState(), 1, all), 2, later), failure(1, all))
    expect(failedLast.failed).toEqual([])
  })
  it("clears a failure on retry or dismiss", () => {
    const failed = relabelFailed(start(emptyRelabelState(), 1, one), failure(1, one))
    expect(start(failed, 2, one).failed).toEqual([])
    expect(dismissFailure(failed, 1).failed).toEqual([])
  })
})

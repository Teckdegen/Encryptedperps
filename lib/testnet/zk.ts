/**
 * Private perps (testnet): the trader's side, in the browser. A port of zkperps lib/notes,
 * tree, ecies, wallet and engine.resolveMine; kept byte for byte compatible with the circuits
 * and with the operators (who decrypt orders with the Node code).
 *
 * The spend key never leaves the browser. Every note a trader owns can be rebuilt from public
 * chain data with it: deposits and change notes are encrypted to the trader's own viewing key,
 * and every order carries a copy for its owner.
 */
import { secp256k1 } from "@noble/curves/secp256k1";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { bytesToHex, concat, hexToBytes, keccak256, sha256, toBytes } from "viem";

/* ------------------------------------------------------------------ field + Poseidon */

export const FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n; // bn254 scalar field r
const ROUNDS_F = 8;
const ROUNDS_P = [56, 57, 56, 60, 60, 63, 64, 63, 60, 66, 60, 65, 70, 60, 64, 68];
let PC: { C: bigint[][]; M: bigint[][][] } | null = null;

const mod = (a: bigint) => ((a % FIELD) + FIELD) % FIELD;
const pow5 = (a: bigint) => {
  const s = (a * a) % FIELD;
  return (((s * s) % FIELD) * a) % FIELD;
};

/** Loads the Poseidon round constants (same as circomlib) once. */
let poseidonLoad: Promise<void> | null = null;
export function initPoseidon(constantsUrl: string): Promise<void> {
  if (PC) return Promise.resolve();
  // one download, however many callers ask at once; a failure lets the next call try again
  return (poseidonLoad ??= (async () => {
    const raw = (await (await fetch(constantsUrl)).json()) as { C: string[][]; M: string[][][] };
    PC = { C: raw.C.map((r) => r.map((x) => BigInt(x))), M: raw.M.map((m) => m.map((r) => r.map((x) => BigInt(x)))) };
  })().catch((e) => {
    poseidonLoad = null;
    throw e;
  }));
}
export function setPoseidonConstants(raw: { C: string[][]; M: string[][][] }) {
  PC = { C: raw.C.map((r) => r.map((x) => BigInt(x))), M: raw.M.map((m) => m.map((r) => r.map((x) => BigInt(x)))) };
}

/** Poseidon over bn254, circomlib parameters (reference permutation). */
export function H(...xs: bigint[]): bigint {
  if (!PC) throw new Error("Poseidon not loaded");
  const t = xs.length + 1;
  const C = PC.C[t - 2];
  const M = PC.M[t - 2];
  if (!C || !M) throw new Error(`no Poseidon constants for ${xs.length} inputs`);
  const nP = ROUNDS_P[t - 2];
  let s = [0n, ...xs.map(mod)];
  for (let r = 0; r < ROUNDS_F + nP; r++) {
    s = s.map((a, i) => (a + C[r * t + i]) % FIELD);
    if (r < ROUNDS_F / 2 || r >= ROUNDS_F / 2 + nP) s = s.map(pow5);
    else s[0] = pow5(s[0]);
    s = s.map((_, i) => {
      let acc = 0n;
      for (let j = 0; j < t; j++) acc += M[i][j] * s[j];
      return acc % FIELD;
    });
  }
  return s[0];
}

/* ------------------------------------------------------------------ notes */

export const TAG = { CASH: 1n, POS: 2n, ORDER: 3n };
export const KIND = { OPEN: 1n, CLOSE: 2n };
export const FUNDING_SCALE = 10n ** 12n;
export const MARKETS = ["BTC/USD", "ETH/USD", "EUR/USD", "GBP/USD", "USD/JPY"];
export const MAX_LIMIT = (1n << 48n) - 1n;

export function randomField(): bigint {
  for (;;) {
    const b = crypto.getRandomValues(new Uint8Array(32));
    const x = BigInt(bytesToHex(b)) & ((1n << 253n) - 1n);
    if (x !== 0n && x < FIELD) return x;
  }
}

export type Position = { market: bigint; isLong: bigint; size: bigint; collateral: bigint; entry: bigint; fundingEntry: bigint };
export type Order = Position & { kind: bigint; limit: bigint; blinding: bigint; ownerPub: bigint; commitment: bigint };
export type CashNote = { type: "cash"; blinding: bigint; amount: bigint; commitment: bigint };
export type PositionNote = Position & { type: "position"; blinding: bigint; commitment: bigint };
export type Note = CashNote | PositionNote;

export const ownerPub = (spendKey: bigint) => H(spendKey);
export const cashCommitment = (pub: bigint, blinding: bigint, amount: bigint) => H(TAG.CASH, pub, blinding, amount);
export const positionCommitment = (pub: bigint, blinding: bigint, p: Position) =>
  H(TAG.POS, pub, blinding, p.market, p.isLong, p.size, p.collateral, p.entry, p.fundingEntry);
export const orderCommitment = (pub: bigint, blinding: bigint, o: Omit<Order, "blinding" | "ownerPub" | "commitment">) =>
  H(TAG.ORDER, pub, blinding, o.kind, o.market, o.isLong, o.size, o.collateral, o.entry, o.fundingEntry, o.limit);
export const nullifierOf = (commitment: bigint, blinding: bigint) => H(commitment, blinding);
const outBlinding = (blinding: bigint) => H(blinding, 7n);

/* ------------------------------------------------------------------ Merkle tree (depth 20) */

export const DEPTH = 20;
export class MerkleTree {
  zeros: bigint[] = [0n];
  leaves: bigint[] = [];
  private layers: bigint[][] | null = null;
  constructor(leaves: bigint[] = []) {
    for (let i = 1; i <= DEPTH; i++) this.zeros.push(H(this.zeros[i - 1], this.zeros[i - 1]));
    this.leaves = leaves.slice();
  }
  insert(leaf: bigint) {
    this.leaves.push(leaf);
    this.layers = null;
  }
  indexOf(leaf: bigint) {
    return this.leaves.indexOf(leaf);
  }
  private build() {
    if (this.layers) return this.layers;
    const layers = [this.leaves.slice()];
    for (let l = 0; l < DEPTH; l++) {
      const cur = layers[l];
      const next: bigint[] = [];
      for (let i = 0; i < cur.length; i += 2) next.push(H(cur[i], i + 1 < cur.length ? cur[i + 1] : this.zeros[l]));
      layers.push(next);
    }
    return (this.layers = layers);
  }
  root() {
    return this.leaves.length === 0 ? this.zeros[DEPTH] : this.build()[DEPTH][0];
  }
  path(index: number) {
    const layers = this.build();
    const pathElements: bigint[] = [];
    const pathIndices: bigint[] = [];
    let idx = index;
    for (let l = 0; l < DEPTH; l++) {
      const sib = idx ^ 1;
      pathElements.push(sib < layers[l].length ? layers[l][sib] : this.zeros[l]);
      pathIndices.push(BigInt(idx & 1));
      idx >>= 1;
    }
    return { pathElements, pathIndices };
  }
}

/* ------------------------------------------------------------------ ECIES (secp256k1 + AES-256-GCM), wire compatible with lib/ecies.js */

// Some wallet libraries add BigInt.prototype.toJSON, which turns bigints into plain strings before
// a replacer sees them. Read the raw value from the holder so bigints are always tagged.
function replacer(this: Record<string, unknown>, k: string, v: unknown) {
  const raw = this[k];
  return typeof raw === "bigint" ? { $b: raw.toString() } : v;
}
// Note and order fields that are numbers. Notes written while that toJSON patch was active hold
// them as plain decimal strings; read those as bigints too.
const BIG_FIELDS = new Set(["blinding", "amount", "commitment", "ownerPub", "kind", "market", "isLong", "size", "collateral", "entry", "fundingEntry", "limit"]);
const reviver = (k: string, v: unknown) => {
  if (v && typeof v === "object" && "$b" in v) return BigInt((v as { $b: string }).$b);
  if (typeof v === "string" && BIG_FIELDS.has(k) && /^\d+$/.test(v)) return BigInt(v);
  return v;
};

async function aesKey(shared: Uint8Array, use: KeyUsage) {
  const digest = await crypto.subtle.digest("SHA-256", shared as BufferSource);
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, [use]);
}

/** Layout: ephemeral public key (65) | iv (12) | tag (16) | ciphertext. */
export async function encrypt(publicKey: `0x${string}`, obj: unknown): Promise<`0x${string}`> {
  const eph = secp256k1.utils.randomPrivateKey();
  const shared = secp256k1.getSharedSecret(eph, hexToBytes(publicKey), false);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const out = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(shared, "encrypt"), new TextEncoder().encode(JSON.stringify(obj, replacer))));
  return bytesToHex(concat([secp256k1.getPublicKey(eph, false), iv, out.slice(-16), out.slice(0, -16)]));
}

export async function tryDecrypt<T = unknown>(privateKey: `0x${string}`, hex: string): Promise<T | null> {
  try {
    const b = hexToBytes(hex as `0x${string}`);
    if (b.length < 94) return null;
    const shared = secp256k1.getSharedSecret(hexToBytes(privateKey), b.slice(0, 65), false);
    const ct = concat([b.slice(93), b.slice(77, 93)]);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(65, 77) }, await aesKey(shared, "decrypt"), ct as BufferSource);
    return JSON.parse(new TextDecoder().decode(pt), reviver) as T;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ post-quantum sealing, wire compatible with zkperps lib/pq.js
 * Orders: a fresh key, Shamir split t-of-n; each share sealed to one operator with ML-KEM-768
 * plus secp256k1 (closed unless both break). Notes to self: AES with a key from the viewing key. */

const utf8 = (s: string) => new TextEncoder().encode(s);
const sha = (...parts: (Uint8Array | string)[]) => sha256(concat(parts.map((p) => (typeof p === "string" ? utf8(p) : p))), "bytes");
const b32 = (x: bigint) => hexToBytes(`0x${x.toString(16).padStart(64, "0")}`);
const enc = (obj: unknown) => utf8(JSON.stringify(obj, replacer));

/** iv (12) | tag (16) | ciphertext, like Node's AES-GCM layout in lib/pq.js. */
async function aesSeal(key: Uint8Array, pt: Uint8Array, aad?: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await crypto.subtle.importKey("raw", key as BufferSource, "AES-GCM", false, ["encrypt"]);
  const out = new Uint8Array(await crypto.subtle.encrypt(aad ? { name: "AES-GCM", iv, additionalData: aad as BufferSource } : { name: "AES-GCM", iv }, k, pt as BufferSource));
  return concat([iv, out.slice(-16), out.slice(0, -16)]);
}
async function aesOpen(key: Uint8Array, blob: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, "AES-GCM", false, ["decrypt"]);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.slice(0, 12) }, k, concat([blob.slice(28), blob.slice(12, 28)]) as BufferSource));
}

async function boxSeal(to: { kemPk: `0x${string}`; ecPub: `0x${string}` }, pt: Uint8Array, ctx: string) {
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(hexToBytes(to.kemPk));
  const eph = secp256k1.utils.randomPrivateKey();
  const ephPub = secp256k1.getPublicKey(eph, false);
  const ec = secp256k1.getSharedSecret(eph, hexToBytes(to.ecPub), false);
  const key = sha("ef/box/v1", sharedSecret, ec, cipherText, ephPub, ctx);
  return concat([cipherText, ephPub, await aesSeal(key, pt)]);
}

const FR = FIELD;
function randFr() {
  for (;;) {
    const x = BigInt(bytesToHex(crypto.getRandomValues(new Uint8Array(32)))) & ((1n << 254n) - 1n);
    if (x > 0n && x < FR) return x;
  }
}

export type Committee = { threshold: number; operators: { index: number; kemPk: `0x${string}`; publicShare: `0x${string}` }[] };

/** Seal an order to the operator committee: only `threshold` of them together can open it. */
export async function sealOrder(committee: Committee, obj: unknown): Promise<`0x${string}`> {
  const t = committee.threshold;
  const ops = committee.operators;
  const coeffs = [randFr(), ...Array.from({ length: t - 1 }, randFr)];
  const f = (x: number) => coeffs.reduceRight((acc, c) => (acc * BigInt(x) + c) % FR, 0n);
  const parts: Uint8Array[] = [new Uint8Array([0x51, t, ops.length])];
  for (const op of ops) {
    const blob = await boxSeal({ kemPk: op.kemPk, ecPub: op.publicShare }, b32(f(op.index)), `order-share/${op.index}`);
    parts.push(new Uint8Array([op.index, blob.length >> 8, blob.length & 0xff]), blob);
  }
  const header = concat(parts);
  return bytesToHex(concat([header, await aesSeal(sha("ef/order/v1", b32(coeffs[0])), enc(obj), header)]));
}

const selfKey = (viewKey: `0x${string}`) => sha("ef/self/v1", hexToBytes(viewKey));
export async function sealSelf(viewKey: `0x${string}`, obj: unknown): Promise<`0x${string}`> {
  return bytesToHex(concat([new Uint8Array([0x53]), await aesSeal(selfKey(viewKey), enc(obj))]));
}
export async function openSelf<T = unknown>(viewKey: `0x${string}`, ct: string): Promise<T | null> {
  try {
    const b = hexToBytes(ct as `0x${string}`);
    if (b[0] !== 0x53) return null;
    return JSON.parse(new TextDecoder().decode(await aesOpen(selfKey(viewKey), b.slice(1))), reviver) as T;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ keys */

export type Keys = { spendKey: bigint; pub: bigint; viewKey: `0x${string}`; viewPub: `0x${string}` };

/** Spend key from a wallet signature: the same wallet always gets the same private account. */
export function keysFromSignature(signature: `0x${string}`): Keys {
  return keysFromSpendKey(BigInt(keccak256(signature)) & ((1n << 253n) - 1n));
}
export function keysFromSpendKey(spendKey: bigint): Keys {
  const viewKey = keccak256(toBytes("encrypted-finance/view/" + spendKey.toString()));
  return { spendKey, pub: ownerPub(spendKey), viewKey, viewPub: bytesToHex(secp256k1.getPublicKey(hexToBytes(viewKey), false)) };
}
export const SIGN_MESSAGE = "Encrypted Finance private account (testnet)\n\nSigning this creates your private trading key. It costs nothing and sends no transaction.";

/* ------------------------------------------------------------------ actions (proof inputs) */

export type Relay = { relayer: `0x${string}`; fee: bigint };
export type Tiers = { tierSize1: bigint; tierSize2: bigint; lev0: bigint; lev1: bigint; lev2: bigint };

const cashNote = (k: Keys, amount: bigint, blinding = randomField()): CashNote => ({ type: "cash", blinding, amount, commitment: cashCommitment(k.pub, blinding, amount) });

function spendPath(tree: MerkleTree, note: { commitment: bigint; blinding: bigint }) {
  const index = tree.indexOf(note.commitment);
  if (index < 0) throw new Error("This note is not on chain yet. Try again in a few seconds.");
  return { root: tree.root(), ...tree.path(index), nullifier: nullifierOf(note.commitment, note.blinding) };
}

/** Notes to self are symmetric: quantum safe, and only this key opens them. */
export const sealForSelf = (k: Keys, obj: unknown) => sealSelf(k.viewKey, obj);

export function depositAction(k: Keys, amount: bigint) {
  const note = cashNote(k, amount);
  return { note, input: { commitment: note.commitment, amount, ownerPub: k.pub, blinding: note.blinding } };
}

export function withdrawAction(k: Keys, tree: MerkleTree, note: CashNote, amount: bigint, recipient: `0x${string}`, relay: Relay) {
  const s = spendPath(tree, note);
  const change = cashNote(k, note.amount - amount - relay.fee);
  if (change.amount < 0n) throw new Error("Not enough in this note.");
  return {
    change, root: s.root, nullifier: s.nullifier,
    input: {
      root: s.root, nullifier: s.nullifier, amount, recipient: BigInt(recipient), changeCommitment: change.commitment, relayer: BigInt(relay.relayer), fee: relay.fee,
      spendKey: k.spendKey, blinding: note.blinding, noteAmount: note.amount, changeBlinding: change.blinding, pathElements: s.pathElements, pathIndices: s.pathIndices,
    },
  };
}

export async function openAction(
  k: Keys, tree: MerkleTree, note: CashNote,
  o: { market: bigint; isLong: bigint; size: bigint; collateral: bigint; limit: bigint },
  tiers: Tiers, committee: Committee, relay: Relay,
) {
  const s = spendPath(tree, note);
  const change = cashNote(k, note.amount - o.collateral - relay.fee);
  if (change.amount < 0n) throw new Error("Not enough in your private balance for this margin plus the 0.10 fee.");
  const blinding = randomField();
  const base = { kind: KIND.OPEN, market: o.market, isLong: o.isLong, size: o.size, collateral: o.collateral, entry: 0n, fundingEntry: 0n, limit: o.limit };
  const order: Order = { ...base, blinding, ownerPub: k.pub, commitment: orderCommitment(k.pub, blinding, base) };
  // same field order as lib/wallet.js, so the operators read it the same way
  const wire = { kind: order.kind, market: order.market, isLong: order.isLong, size: order.size, collateral: order.collateral, entry: 0n, fundingEntry: 0n, limit: order.limit, blinding, ownerPub: k.pub, commitment: order.commitment };
  return {
    order, change, root: s.root, nullifier: s.nullifier,
    forCommittee: await sealOrder(committee, wire),
    forOwner: await sealForSelf(k, wire),
    changeCiphertext: await sealForSelf(k, change),
    input: {
      root: s.root, nullifier: s.nullifier, orderCommitment: order.commitment, changeCommitment: change.commitment,
      tierSize1: tiers.tierSize1, tierSize2: tiers.tierSize2, lev0: tiers.lev0, lev1: tiers.lev1, lev2: tiers.lev2, relayer: BigInt(relay.relayer), fee: relay.fee,
      spendKey: k.spendKey, blinding: note.blinding, noteAmount: note.amount, pathElements: s.pathElements, pathIndices: s.pathIndices,
      changeBlinding: change.blinding, orderBlinding: blinding, market: o.market, isLong: o.isLong, size: o.size, collateral: o.collateral, limit: o.limit,
    },
  };
}

export async function closeAction(k: Keys, tree: MerkleTree, pos: PositionNote, committee: Committee) {
  const s = spendPath(tree, pos);
  const limit = pos.isLong === 1n ? 0n : MAX_LIMIT; // market close
  const blinding = randomField();
  const base = { kind: KIND.CLOSE, market: pos.market, isLong: pos.isLong, size: pos.size, collateral: pos.collateral, entry: pos.entry, fundingEntry: pos.fundingEntry, limit };
  const order: Order = { ...base, blinding, ownerPub: k.pub, commitment: orderCommitment(k.pub, blinding, base) };
  const wire = { kind: order.kind, market: order.market, isLong: order.isLong, size: order.size, collateral: order.collateral, entry: order.entry, fundingEntry: order.fundingEntry, limit, blinding, ownerPub: k.pub, commitment: order.commitment };
  return {
    order, root: s.root, nullifier: s.nullifier,
    forCommittee: await sealOrder(committee, wire),
    forOwner: await sealForSelf(k, wire),
    input: {
      root: s.root, nullifier: s.nullifier, orderCommitment: order.commitment,
      spendKey: k.spendKey, blinding: pos.blinding, market: pos.market, isLong: pos.isLong, size: pos.size, collateral: pos.collateral, entry: pos.entry, fundingEntry: pos.fundingEntry,
      pathElements: s.pathElements, pathIndices: s.pathIndices, orderBlinding: blinding, limit,
    },
  };
}

/* ------------------------------------------------------------------ settlement (mirror of lib/engine.js) */

export type BatchState = { prices: bigint[]; marks: bigint[]; funding: bigint[]; openAllowed: bigint[]; session: bigint[]; oiCap: bigint[] };

function positionValue(isLong: boolean, p: Position, price: bigint, funding: bigint) {
  const FS = FUNDING_SCALE;
  const sp = p.size * price;
  const se = p.size * p.entry;
  const ce = p.collateral * p.entry;
  const u = sp * FS + se * p.fundingEntry;
  const v = se * FS + se * funding;
  return isLong ? { A: ce * FS + u, B: v, seScaled: se * FS } : { A: ce * FS + v, B: u, seScaled: se * FS };
}

/** max(0, collateral + PnL - funding owed), before the close fee. */
export function closeValue(p: Position, price: bigint, funding: bigint) {
  const { A, B } = positionValue(p.isLong === 1n, p, price, funding);
  return A >= B ? (A - B) / (p.entry * FUNDING_SCALE) : 0n;
}

/** The mark price at which this position is liquidated (ignores funding still to accrue). */
export function liquidationPrice(p: Position, mmBps: bigint) {
  // collateral + size*(px-entry)/entry = size*mm  =>  px = entry * (1 - (collateral - size*mm)/size) for a long
  const buffer = p.collateral - (p.size * mmBps) / 10000n;
  const move = (p.entry * buffer) / p.size;
  return p.isLong === 1n ? p.entry - move : p.entry + move;
}

type Outcome = { filled: boolean; fee: bigint; out: Note };

function clearOrder(o: Order, st: BatchState, feeBps: bigint, force: boolean): Outcome {
  const m = Number(o.market);
  const p = st.prices[m];
  const F = st.funding[m];
  const fee = (o.size * feeBps) / 10000n;
  const ob = outBlinding(o.blinding);
  if (o.kind === KIND.OPEN) {
    if (force) {
      const pos: Position = { market: o.market, isLong: o.isLong, size: o.size, collateral: o.collateral - fee, entry: p, fundingEntry: F };
      return { filled: true, fee, out: { type: "position", blinding: ob, ...pos, commitment: positionCommitment(o.ownerPub, ob, pos) } };
    }
    return { filled: false, fee, out: { type: "cash", blinding: ob, amount: o.collateral, commitment: cashCommitment(o.ownerPub, ob, o.collateral) } };
  }
  if (force) {
    const gross = closeValue(o, p, F);
    const payout = gross >= fee ? gross - fee : 0n;
    return { filled: true, fee, out: { type: "cash", blinding: ob, amount: payout, commitment: cashCommitment(o.ownerPub, ob, payout) } };
  }
  const pos: Position = { market: o.market, isLong: o.isLong, size: o.size, collateral: o.collateral, entry: o.entry, fundingEntry: o.fundingEntry };
  return { filled: false, fee, out: { type: "position", blinding: ob, ...pos, commitment: positionCommitment(o.ownerPub, ob, pos) } };
}

/** Which note did my order become? Checks both outcomes against the published output commitment. */
export function resolveMine(o: Order, st: BatchState, feeBps: bigint, outCommitment: bigint): Outcome {
  for (const force of [true, false]) {
    const r = clearOrder(o, st, feeBps, force);
    if (r.out.commitment === outCommitment) return r;
  }
  throw new Error("output does not match this order");
}

/* ------------------------------------------------------------------ proving (snarkjs, loaded as a script) */

type Snark = { groth16: { fullProve: (input: unknown, wasm: string, zkey: string) => Promise<{ proof: { pi_a: string[]; pi_b: string[][]; pi_c: string[] } }> } };
const stringify = (x: unknown): unknown =>
  typeof x === "bigint" ? x.toString() : Array.isArray(x) ? x.map(stringify) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, stringify(v)])) : x;

export type SolProof = { a: string[]; b: string[][]; c: string[] };

export async function prove(snarkjs: Snark, filesBase: string, circuit: "deposit" | "open_order" | "close_order" | "withdraw", input: unknown): Promise<SolProof> {
  const { proof } = await snarkjs.groth16.fullProve(stringify(input), `${filesBase}/${circuit}.wasm`, `${filesBase}/${circuit}.zkey`);
  return {
    a: [proof.pi_a[0], proof.pi_a[1]],
    b: [
      [proof.pi_b[0][1], proof.pi_b[0][0]],
      [proof.pi_b[1][1], proof.pi_b[1][0]],
    ],
    c: [proof.pi_c[0], proof.pi_c[1]],
  };
}

/* ------------------------------------------------------------------ rebuilding a trader's private account from the chain */

export type Scan = {
  head: number;
  nextSettle: number;
  notes: { c: string; ct: string }[];
  nullifiers: string[];
  /** nullifier -> block time (ms) it was spent; older nodes leave it out */
  spentAt?: Record<string, number | null>;
  orders: { b: number; s: number; c: string; o: string }[];
  batches: Record<string, { state: Record<keyof BatchState, string[]>; outs: string[]; tx: string; at?: number | null }>;
};

export type HistoryItem =
  | { kind: "open"; order: Order; batch: number; filled: boolean; price: bigint; tx: string; at: number | null }
  | { kind: "close"; order: Order; batch: number; filled: boolean; price: bigint; payout: bigint; tx: string; at: number | null }
  | { kind: "liquidated"; position: PositionNote; at: number | null };

export type Account = {
  cash: CashNote[]; // unspent
  positions: PositionNote[]; // unspent
  pending: { order: Order; batch: number }[];
  history: HistoryItem[];
  balance: bigint;
};

const toState = (s: Record<keyof BatchState, string[]>): BatchState => ({
  prices: s.prices.map(BigInt), marks: s.marks.map(BigInt), funding: s.funding.map(BigInt), openAllowed: s.openAllowed.map(BigInt), session: s.session.map(BigInt), oiCap: s.oiCap.map(BigInt),
});

/** Decrypts are slow-ish (one ECDH each), so results are cached per ciphertext across polls. */
export class AccountScanner {
  private seen = new Map<string, unknown>();
  private k: Keys;
  private feeBps: bigint;
  constructor(k: Keys, feeBps: bigint) {
    this.k = k;
    this.feeBps = feeBps;
  }

  private async open<T>(ct: string): Promise<T | null> {
    if (!ct || ct === "0x") return null;
    if (this.seen.has(ct)) return this.seen.get(ct) as T | null;
    // current notes are symmetric (0x53); older testnet notes used ECIES to the viewing key
    const v = ct.startsWith("0x53") ? await openSelf<T>(this.k.viewKey, ct) : await tryDecrypt<T>(this.k.viewKey, ct);
    this.seen.set(ct, v);
    return v;
  }

  async account(scan: Scan): Promise<Account> {
    const k = this.k;
    const spent = new Set(scan.nullifiers);
    const onChain = new Set(scan.notes.map((n) => n.c));
    const mine: Note[] = [];
    for (const n of scan.notes) {
      const v = await this.open<CashNote>(n.ct);
      if (v && v.type === "cash" && cashCommitment(k.pub, v.blinding, v.amount) === BigInt(n.c)) mine.push({ ...v, commitment: BigInt(n.c) });
    }
    const pending: Account["pending"] = [];
    const history: HistoryItem[] = [];
    const closes: Order[] = [];
    for (const e of scan.orders) {
      const o = await this.open<Order>(e.o);
      if (!o || o.ownerPub !== k.pub || orderCommitment(k.pub, o.blinding, o) !== BigInt(e.c)) continue;
      if (o.kind === KIND.CLOSE) closes.push(o);
      const b = scan.batches[String(e.b)];
      if (!b) {
        pending.push({ order: o, batch: e.b });
        continue;
      }
      const st = toState(b.state);
      const r = resolveMine(o, st, this.feeBps, BigInt(b.outs[e.s]));
      if (onChain.has(r.out.commitment.toString())) mine.push(r.out);
      const price = st.prices[Number(o.market)];
      if (o.kind === KIND.OPEN) history.push({ kind: "open", order: o, batch: e.b, filled: r.filled, price, tx: b.tx, at: b.at ?? null });
      else history.push({ kind: "close", order: o, batch: e.b, filled: r.filled, price, payout: r.out.type === "cash" ? r.out.amount : 0n, tx: b.tx, at: b.at ?? null });
    }
    const isSpent = (n: Note) => spent.has(nullifierOf(n.commitment, n.blinding).toString());
    const cash = mine.filter((n): n is CashNote => n.type === "cash" && !isSpent(n));
    const positions = mine.filter((n): n is PositionNote => n.type === "position" && !isSpent(n));
    const same = (a: Position, b: Position) => a.market === b.market && a.isLong === b.isLong && a.size === b.size && a.collateral === b.collateral && a.entry === b.entry && a.fundingEntry === b.fundingEntry;
    for (const p of mine) {
      if (p.type === "position" && isSpent(p) && !closes.some((c) => same(c, p))) history.push({ kind: "liquidated", position: p, at: scan.spentAt?.[nullifierOf(p.commitment, p.blinding).toString()] ?? null });
    }
    history.reverse();
    return { cash: cash.sort((a, b) => (b.amount > a.amount ? 1 : -1)), positions, pending, history, balance: cash.reduce((s, n) => s + n.amount, 0n) };
  }
}

/** Leverage limit for a size, from the risk tiers. */
export function maxLeverage(size: bigint, t: Tiers) {
  return size <= t.tierSize1 ? t.lev0 : size <= t.tierSize2 ? t.lev1 : t.lev2;
}

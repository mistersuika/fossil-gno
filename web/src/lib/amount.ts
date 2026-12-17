const UNIT = 1_000_000n;
export const MIN_STAKE = 2n * UNIT;

export function parseStake(value: string): bigint {
  const stake = parseGnot(value);
  if (stake < MIN_STAKE) throw new Error("Minimum stake is 2 GNOT.");
  return stake;
}
const MAX_INT64 = 9_223_372_036_854_775_807n;

export function parseGnot(value: string): bigint {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(trimmed)) {
    throw new Error("Enter a positive GNOT amount with no more than six decimal places.");
  }
  const [whole, fraction = ""] = trimmed.split(".");
  const amount = BigInt(whole) * UNIT + BigInt(fraction.padEnd(6, "0") || "0");
  if (amount < 1n || amount > MAX_INT64) throw new Error("Amount exceeds the realm limits.");
  return amount;
}

export function formatGnot(ugnot: bigint): string {
  const negative = ugnot < 0n;
  const absolute = negative ? -ugnot : ugnot;
  const whole = absolute / UNIT;
  const fraction = (absolute % UNIT).toString().padStart(6, "0").replace(/0+$/, "");
  return `${negative ? "−" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

export function formatDate(seconds: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(seconds * 1000));
}

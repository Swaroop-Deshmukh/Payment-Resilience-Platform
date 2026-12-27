/**
 * Formats integer paise into an INR string (e.g. 150050 -> "₹1,500.50")
 * without using floating-point arithmetic.
 */
export function formatInrFromPaise(paise: number): string {
  const safePaise = Math.trunc(paise);
  const isNegative = safePaise < 0;
  const abs = Math.abs(safePaise);
  const rupees = Math.trunc(abs / 100);
  const remainderPaise = abs % 100;

  const formattedRupees = new Intl.NumberFormat("en-IN").format(rupees);
  const paddedPaise = String(remainderPaise).padStart(2, "0");
  return `${isNegative ? "-" : ""}₹${formattedRupees}.${paddedPaise}`;
}

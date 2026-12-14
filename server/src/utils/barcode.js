export function computeEan13CheckDigit(twelveDigits) {
  if (!/^\d{12}$/.test(twelveDigits)) {
    throw new Error("EAN-13 base must be exactly 12 digits");
  }
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

export function isValidEan13(code) {
  if (!/^\d{13}$/.test(code)) return false;
  return computeEan13CheckDigit(code.slice(0, 12)) === code[12];
}

/** Generates a valid internal EAN-13 in the 200-299 in-store range. */
export function generateInternalEan13(seq, prefix = "200") {
  const body = `${prefix}${String(seq).padStart(9, "0")}`.slice(0, 12);
  return `${body}${computeEan13CheckDigit(body)}`;
}

export function generateCode128(kind, seq) {
  return `${kind}-${String(seq).padStart(6, "0")}`;
}

export function detectBarcodeType(code) {
  return isValidEan13(code) ? "EAN13" : "CODE128";
}

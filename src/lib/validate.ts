// Grameenphone numbers start with 017 or 013 and have 11 digits.
// Accepts +88017..., 88017..., 017..., with spaces or dashes.
export function normaliseBdNumber(raw: string): string {
  let d = (raw || '').replace(/\D/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  return d;
}

export function isGpNumber(raw: string): boolean {
  return /^01[37]\d{8}$/.test(normaliseBdNumber(raw));
}

export function isBdMobile(raw: string): boolean {
  return /^01[3-9]\d{8}$/.test(normaliseBdNumber(raw));
}

export function maskNumber(n: string): string {
  return '+88 ' + n.slice(0, 3) + '•••••' + n.slice(-3);
}

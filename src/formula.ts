// Tabs and line breaks are dangerous even when followed by plain text.
export function isFormulaLike(raw: string): boolean {
  return /^[^\S\t\r\n]*[\t\r\n=+@＝＋＠－-]/u.test(raw)
}

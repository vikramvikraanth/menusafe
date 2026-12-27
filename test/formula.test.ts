import { describe, expect, it } from 'vitest'
import { isFormulaLike } from '../src/formula'

describe('spreadsheet formula prefixes', () => {
  for (const prefix of ['=', '+', '-', '@', '＝', '＋', '－', '＠', '\t', '\r', '\n']) {
    it(`flags ${JSON.stringify(prefix)} before trimming`, () => {
      for (const space of ['', ' ', '  ', '\u00a0', '\u3000', '\ufeff', ' \u2003 ']) {
        expect(isFormulaLike(space + prefix + 'menu.csv')).toBe(true)
        expect(isFormulaLike(space + prefix)).toBe(true)
      }
    })
  }
  it.each(['', '  ', 'NONE', ' B07', 'fish+chips', 'sauce\nnew', 'A-B', 'a@b'])(
    'allows ordinary data %j', value => expect(isFormulaLike(value)).toBe(false),
  )
})

import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const css = readFileSync('src/styles.css', 'utf8')
const [names, rules] = [css.slice(0, css.indexOf('}')), css.slice(css.indexOf('}'))]

test('dark mode: colours are only written in the list at the top', () => {
  // Black shadows are the same in both modes.
  expect(rules.match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl|oklch)a?\((?!0 0 0 \/)[^)]*\)|\b(?:white|black)\b(?!-)/gi) ?? []).toEqual([])
})

test('every colour name used is in the list', () => {
  const used = [...new Set(rules.match(/var\(--[\w-]+/g))].map(name => name.slice(4)).filter(name => name !== '--c') // --c comes from each label
  expect(used.filter(name => !names.includes(`${name}:`))).toEqual([])
})

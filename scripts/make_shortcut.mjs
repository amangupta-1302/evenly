// Makes the iPhone's "Add to Evenly" Shortcut and opens it in the Shortcuts app to be added. iCloud then puts it on the phone.
// server/phone.ts reads the files it saves. It was written from what exported Shortcuts look like: Apple has no docs for the format.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const actions = []
const uuid = () => randomUUID().toUpperCase()

// Adds an action and gives back a reference to its result.
function add(name, params = {}) {
  const UUID = uuid()
  actions.push({ WFWorkflowActionIdentifier: `is.workflow.actions.${name}`, WFWorkflowActionParameters: { UUID, ...params } })
  return { Type: 'ActionOutput', OutputUUID: UUID, OutputName: name }
}
const attach = ref => ({ Value: ref, WFSerializationType: 'WFTextTokenAttachment' })
// Text with references in it: each is one placeholder character, listed by its place.
function text(parts, ...refs) {
  let string = parts[0]
  const attachmentsByRange = {}
  refs.forEach((ref, i) => { attachmentsByRange[`{${string.length}, 1}`] = ref; string += `\uFFFC${parts[i + 1]}` })
  return { Value: { string, attachmentsByRange }, WFSerializationType: 'WFTextTokenString' }
}
const as = (ref, WFDateFormat) => ({ ...ref, Aggrandizements: [{ Type: 'WFDateFormatVariableAggrandizement', WFDateFormatStyle: 'Custom', WFDateFormat }] })
const now = { Type: 'CurrentDate' }

// A variable that was never set is blank, which the Mac reads as "not given".
const variable = name => ({ Type: 'Variable', VariableName: name })
const set = (name, ref) => add('setvariable', { WFVariableName: name, WFInput: attach(ref) })
const ask = (prompt, type, more = {}) => add('ask', { WFAskActionPrompt: prompt, WFInputType: type, ...more })
const askNumber = prompt => ask(prompt, 'Number', { WFAskActionAllowsDecimalNumbers: true, WFAskActionAllowsNegativeNumbers: false })
const choose = (prompt, from, more = {}) => add('choosefromlist', { WFInput: attach(from), WFChooseFromListActionPrompt: prompt, ...more })

const lists = add('detect.dictionary', { WFInput: attach(add('documentpicker.open', { WFGetFilePath: 'Evenly/lists.json', WFShowFilePicker: false, WFFileErrorIfNotFound: true })) })
const list = key => add('getvalueforkey', { WFInput: attach(lists), WFDictionaryKey: key, WFGetDictionaryValueType: 'Value' })

set('Date', add('date', { WFDateActionMode: 'Current Date' }))
const amount = askNumber('Amount (₹)')
const description = ask('Description', 'Text', { WFAllowsMultilineText: false })
const card = choose('Card', list('cards'))
const category = choose('Category', list('categories'))
const who = choose('Who used it?', list('who'))

const menu = { GroupingIdentifier: uuid() }
add('choosefrommenu', { ...menu, WFControlFlowMode: 0, WFMenuPrompt: text`${description}: ₹${amount}`, WFMenuItems: ['Save', 'More options'] })
add('choosefrommenu', { ...menu, WFControlFlowMode: 1, WFMenuItemTitle: 'Save' })
add('choosefrommenu', { ...menu, WFControlFlowMode: 1, WFMenuItemTitle: 'More options' })
const extras = {
  Date: () => set('Date', ask('Date', 'Date')),
  'Settle month': () => set('Month', choose('Settle month', list('months'))),
  'Discount %': () => set('Percent', askNumber('Discount %')),
  'Discount ₹': () => set('Rupees', askNumber('Discount ₹')),
  Refund: () => set('Refund', add('gettext', { WFTextActionText: 'Yes' })),
}
const ticked = choose('Tick what you need', add('list', { WFItems: Object.keys(extras) }), { WFChooseFromListActionSelectMultiple: true })
const names = add('gettext', { WFTextActionText: text`${ticked}` }) // as one text: "If" looks at only part of a list
for (const [name, then] of Object.entries(extras)) {
  const block = { GroupingIdentifier: uuid() }
  add('conditional', { ...block, WFControlFlowMode: 0, WFInput: { Type: 'Variable', Variable: attach(names) }, WFCondition: 99, WFConditionalActionString: name }) // 99 = contains
  then()
  add('conditional', { ...block, WFControlFlowMode: 2 })
}
add('choosefrommenu', { ...menu, WFControlFlowMode: 2 })

const fields = {
  saved: as(now, "yyyy-MM-dd'T'HH:mm:ssZZZZZ"), date: as(variable('Date'), 'yyyy-MM-dd'), amount, description, card, category, who,
  month: variable('Month'), discountPct: variable('Percent'), discountRs: variable('Rupees'), refund: variable('Refund'),
}
const entry = add('dictionary', {
  WFItems: {
    Value: { WFDictionaryFieldValueItems: Object.entries(fields).map(([key, ref]) => ({ WFItemType: 0, WFKey: text([key]), WFValue: text`${ref}` })) },
    WFSerializationType: 'WFDictionaryFieldValue',
  },
})
add('documentpicker.save', {
  WFInput: attach(add('gettext', { WFTextActionText: text`${entry}` })), // a dictionary as text is JSON
  WFAskWhereToSave: false, WFSaveFileOverwrite: false, WFFileDestinationPath: text`Evenly/new/${as(now, 'yyyy-MM-dd HHmmss')}.json`,
})
add('notification', { WFNotificationActionTitle: 'Saved to Evenly', WFNotificationActionBody: text`${description}: ₹${amount}`, WFNotificationActionSound: false })

const dir = mkdtempSync(join(tmpdir(), 'shortcut-')), plain = join(dir, 'plain.shortcut'), signed = join(dir, 'Add to Evenly.shortcut')
writeFileSync(plain, JSON.stringify({
  WFWorkflowClientVersion: '1200', WFWorkflowMinimumClientVersion: 900, WFWorkflowMinimumClientVersionString: '900',
  WFWorkflowIcon: { WFWorkflowIconGlyphNumber: 59511, WFWorkflowIconStartColor: 463140863 },
  WFWorkflowTypes: [], WFWorkflowInputContentItemClasses: [], WFWorkflowImportQuestions: [], WFWorkflowActions: actions,
}))
execFileSync('plutil', ['-convert', 'binary1', plain])
execFileSync('shortcuts', ['sign', '--input', plain, '--output', signed]) // it holds your Apple identity, so it's never kept in the project
execFileSync('open', ['-a', 'Shortcuts', signed])
console.log('Press Add Shortcut in the Shortcuts app. If you had an older one, delete it.')

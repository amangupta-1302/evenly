"""One-time copy of the "personal" Sheet's xlsx export (data/sheet.xlsx) into the app. Never touches the Sheet.

  python3 scripts/import_sheet.py --print                  parsed rows and the Sheet's own results, as JSON
  python3 scripts/import_sheet.py http://localhost:8888    copy into the app (asks for the password, or reads APP_PASSWORD)

Safe to run again if it stops halfway: rows already in the app are skipped. Don't run it once you use the app,
because it would bring back rows you deleted there.
"""
import datetime
import getpass
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

FILE = Path(__file__).parent.parent / 'data' / 'sheet.xlsx'
MAIN = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
REL_ID = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
HEAD = ['Date', 'Card', 'Description', 'Category', 'Amount', 'Discount % (if different)', 'Discount ₹ (if any)', 'Refund?',
        'Final amount', 'Who used it', 'Roommate owes', 'Settle month', 'Statement closes', 'Bill month', 'My share']


def day(serial):
    return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(serial))).isoformat() if serial is not None else None


def month(serial):
    return day(serial)[:7]


def read_tabs():
    """{tab name: {row number: {column letter: value}}}, blank cells left out."""
    book = zipfile.ZipFile(FILE)
    strings = [''.join(t.text or '' for t in s.iter(MAIN + 't')) for s in ET.fromstring(book.read('xl/sharedStrings.xml'))]
    paths = {r.get('Id'): r.get('Target') for r in ET.fromstring(book.read('xl/_rels/workbook.xml.rels'))}

    def value(cell):
        v = cell.find(MAIN + 'v')
        if v is None or v.text is None:
            return None
        kind = cell.get('t')
        if kind == 's':
            return strings[int(v.text)] or None
        return v.text or None if kind == 'str' else v.text == '1' if kind == 'b' else float(v.text)

    tabs = {}
    for sheet in ET.fromstring(book.read('xl/workbook.xml')).iter(MAIN + 'sheet'):
        rows = tabs[sheet.get('name')] = {}
        for cell in ET.fromstring(book.read('xl/' + paths[sheet.get(REL_ID)].removeprefix('/xl/'))).iter(MAIN + 'c'):
            v = value(cell)
            if v is not None:
                column, row = re.fullmatch(r'([A-Z]+)(\d+)', cell.get('r')).groups()
                rows.setdefault(int(row), {})[column] = v
    return tabs


def parse():
    tabs = read_tabs()
    row_id = lambda tab, n: str(uuid.uuid5(uuid.NAMESPACE_URL, f'expense-tracker/{tab}!{n}'))
    expenses, results = [], {}
    for tab, rows in tabs.items():
        if not re.fullmatch(r'[A-Z][a-z]{2} \d{4}', tab):
            continue
        assert [rows[1].get(c) for c in 'ABCDEFGHIJKLMNO'] == HEAD, f'{tab}: the columns have changed'
        for n, r in sorted(rows.items()):
            if n == 1 or not any(c in r for c in 'ABCDEFGJ'):
                continue
            missing = [HEAD['ABCDEFGHIJKLMNO'.index(c)] for c in 'ABCDEJL' if c not in r]
            assert not missing, f'{tab} row {n} has no {", ".join(missing)}'
            expenses.append({
                'id': row_id(tab, n), 'date': day(r['A']), 'card': r['B'], 'description': r['C'].strip(), 'category': r['D'], 'amount': r['E'],
                'discountPct': r.get('F'), 'discountRs': r.get('G'), 'refund': r.get('H', False), 'who': r['J'], 'month': month(r['L']),
            })
            results[row_id(tab, n)] = {'final': r['I'], 'roommate': r['K'], 'mine': r['O'], 'closes': day(r.get('M'))}

    split, mine, settings = tabs['Monthly Split'], tabs['My Expenses'], tabs['Settings']
    month_rows = [r for n, r in sorted(split.items()) if n > 1 and 'A' in r]
    loans = [(n, r) for n, r in sorted(settings.items()) if n >= 18 and 'D' in r]
    cards = [settings[n] for n in (9, 10, 11)]
    data = {
        'expenses': expenses,
        'months': [{'month': month(r['A']), 'electricity': r.get('B'), 'received': r.get('G')} for r in month_rows if 'B' in r or 'G' in r],
        'settings': {'rent': settings[5]['B'], 'rentShare': settings[2]['B'], 'electricityShare': settings[3]['B'], 'sharedShare': settings[4]['B'],
                     'firstMonth': None},  # only the app has this one: which months were removed from the tabs
        'cards': [{'name': r['A'], 'cycleStart': int(r['B']), 'dueDay': int(r['E']) if 'E' in r else None, 'discountPct': r.get('F')} for r in cards],
        'loans': [{'id': row_id('Settings', n), 'date': day(r['A']), 'person': r['B'].strip(), 'reason': r.get('C', '').strip(), 'amount': r['D'], 'received': r.get('E')}
                  for n, r in loans],
    }
    sheet = {
        'rows': results,
        'roommateMonths': {month(r['A']): [r[c] for c in 'CDEFH'] for r in month_rows},
        'myMonths': {month(mine[n]['A']): mine[n]['E'] for n in range(32, 45)},
        'myCategories': {'month': month(mine[1]['Z']), 'values': {mine[n]['A']: mine[n]['B'] for n in range(6, 28) if n != 25}, 'uncategorised': mine[25]['B']},
        'cards': {r['A']: [day(r['C']), r['D']] for r in cards},
        'owedToMe': settings[15]['B'],
    }
    return data, sheet


def copy_into(url, data):
    host = urllib.parse.urlparse(url)
    assert host.scheme == 'https' or host.hostname in ('localhost', '127.0.0.1'), 'Use https, so the password is not sent in the open'
    cookie = ''

    def call(method, path, body=None):
        request = urllib.request.Request(url.rstrip('/') + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                         headers={'content-type': 'application/json', 'cookie': cookie})
        with urllib.request.urlopen(request) as response:
            return response.headers, response.read()

    get_data = lambda: json.loads(call('GET', '/api/data')[1])
    headers, _ = call('POST', '/api/login', {'password': os.environ.get('APP_PASSWORD') or getpass.getpass('App password: ')})
    cookie = headers['set-cookie'].split(';')[0]

    before = get_data()
    if not before['expenses']:  # first run only, so a second run can't undo changes made in the app
        for table, rows, key in [('settings', [data['settings']], None), ('months', data['months'], 'month'), ('cards', data['cards'], 'name')]:
            for row in rows:
                for field, value in row.items():
                    if field != key:
                        call('PATCH', f'/api/{table}/{urllib.parse.quote(row[key] if key else "flat")}', {'field': field, 'value': value})
    for table in ('loans', 'expenses'):
        have = {row['id'] for row in before[table]}
        new = [row for row in data[table] if row['id'] not in have]
        for row in new:
            call('PUT', f'/api/{table}/{row["id"]}', {k: v for k, v in row.items() if k != 'id'})
        print(f'{table}: {len(new)} copied, {len(data[table]) - len(new)} already there')

    after = get_data()
    in_order = lambda rows: sorted(rows, key=lambda r: r['id'])
    different = [t for t in ('loans', 'expenses') if in_order(after[t]) != in_order(data[t])]
    different += [t for t in ('settings', 'months', 'cards') if after[t] != data[t]]
    print('Every value in the app matches the Sheet export.' if not different else f'DIFFERENT from the export: {", ".join(different)}')
    return not different


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    parsed, own_results = parse()
    if sys.argv[1] == '--print':
        print(json.dumps({'data': parsed, 'sheet': own_results}))
    else:
        sys.exit(0 if copy_into(sys.argv[1], parsed) else 1)

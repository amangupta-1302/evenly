-- Cards, names and month tabs can be changed in Settings.

-- A blank cycle_start = no statement, like UPI. A removed card keeps its expenses but can't be picked for new ones.
ALTER TABLE cards ALTER COLUMN cycle_start DROP NOT NULL;
ALTER TABLE cards ADD COLUMN removed BOOLEAN NOT NULL DEFAULT false;
INSERT INTO cards (name, position) VALUES ('UPI', 4), ('Debit card', 5), ('Cash', 6);

-- Renaming a card renames it on its expenses too.
ALTER TABLE expenses ADD FOREIGN KEY (card) REFERENCES cards (name) ON UPDATE CASCADE;

-- What the app shows for 'Me' and 'Roommate' in expenses.who.
ALTER TABLE settings ADD COLUMN my_name TEXT NOT NULL DEFAULT 'Me', ADD COLUMN roommate_name TEXT NOT NULL DEFAULT 'Roommate';

-- true = added by hand, false = removed, empty = the app decides. Replaces first_month.
ALTER TABLE months ADD COLUMN tab BOOLEAN;
INSERT INTO months (month, tab)
  SELECT DISTINCT settle_month, false FROM expenses, settings WHERE settle_month < first_month
  ON CONFLICT (month) DO UPDATE SET tab = false;
ALTER TABLE settings DROP COLUMN first_month;

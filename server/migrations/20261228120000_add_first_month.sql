-- Months before this one were removed from the tabs. Empty = none were.
ALTER TABLE settings ADD COLUMN first_month TEXT CHECK (first_month ~ '^\d{4}-(0[1-9]|1[0-2])$');

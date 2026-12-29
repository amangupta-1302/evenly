CREATE TABLE expenses (
  id UUID PRIMARY KEY,
  spent_on DATE NOT NULL,
  card TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  discount_pct NUMERIC CHECK (discount_pct BETWEEN 0 AND 1),
  discount_rs NUMERIC(12, 2) CHECK (discount_rs >= 0),
  refund BOOLEAN NOT NULL,
  who TEXT NOT NULL CHECK (who IN ('Me', 'Roommate', 'Shared')),
  settle_month TEXT NOT NULL CHECK (settle_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  added_order BIGINT GENERATED ALWAYS AS IDENTITY -- a timestamp can tie when two rows are saved quickly
);

CREATE TABLE months (
  month TEXT PRIMARY KEY CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  electricity NUMERIC(12, 2) CHECK (electricity >= 0),
  received NUMERIC(12, 2) CHECK (received >= 0)
);

-- One row for the flat.
CREATE TABLE settings (
  id TEXT PRIMARY KEY CHECK (id = 'flat'),
  rent NUMERIC(12, 2) NOT NULL CHECK (rent >= 0),
  rent_share NUMERIC NOT NULL CHECK (rent_share BETWEEN 0 AND 1),
  electricity_share NUMERIC NOT NULL CHECK (electricity_share BETWEEN 0 AND 1),
  shared_share NUMERIC NOT NULL CHECK (shared_share BETWEEN 0 AND 1)
);
INSERT INTO settings VALUES ('flat', 0, 0.5, 0.5, 0.5);

CREATE TABLE cards (
  name TEXT PRIMARY KEY,
  position INT NOT NULL,
  cycle_start INT NOT NULL CHECK (cycle_start BETWEEN 1 AND 28),
  due_day INT CHECK (due_day BETWEEN 1 AND 31),
  discount_pct NUMERIC CHECK (discount_pct BETWEEN 0 AND 1)
);
INSERT INTO cards (name, position, cycle_start) VALUES
  ('Jupiter RuPay Card', 1, 17),
  ('Swiggy HDFC Card', 2, 23),
  ('Amazon ICICI Card', 3, 2);

CREATE TABLE loans (
  id UUID PRIMARY KEY,
  lent_on DATE NOT NULL,
  person TEXT NOT NULL,
  reason TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  received NUMERIC(12, 2) CHECK (received >= 0),
  added_order BIGINT GENERATED ALWAYS AS IDENTITY
);

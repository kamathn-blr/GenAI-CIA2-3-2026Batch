CREATE TABLE customers (
 id integer primary key,
 full_name text not null,
 email text unique not null,
 city text,
 salary numeric(12,2),
 status text
);
CREATE TABLE orders (
 id integer primary key,
 customer_id integer not null references customers(id),
 amount numeric(12,2) not null
);

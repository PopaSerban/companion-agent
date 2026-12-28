-- The book agent now also makes sudoku and maze books.
alter table public.books
  drop constraint books_type_check,
  add constraint books_type_check check (type in ('word_search', 'sudoku', 'maze'));

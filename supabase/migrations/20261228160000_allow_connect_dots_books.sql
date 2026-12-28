-- The book agent now also makes connect-the-dots books.
alter table public.books
  drop constraint books_type_check,
  add constraint books_type_check
    check (type in ('word_search', 'crossword', 'sudoku', 'maze', 'coloring', 'cryptogram', 'connect_dots'));

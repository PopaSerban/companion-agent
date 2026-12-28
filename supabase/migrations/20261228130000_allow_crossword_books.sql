-- The book agent now also makes crosswords.
alter table public.books
  drop constraint books_type_check,
  add constraint books_type_check check (type in ('word_search', 'crossword', 'sudoku', 'maze', 'coloring'));

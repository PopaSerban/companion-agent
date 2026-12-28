-- The book agent now also makes word scrambles, number searches, missing vowels and hangman.
alter table public.books
  drop constraint books_type_check,
  add constraint books_type_check
    check (type in ('word_search', 'crossword', 'sudoku', 'maze', 'coloring', 'cryptogram', 'connect_dots',
      'word_scramble', 'number_search', 'missing_vowels', 'hangman'));

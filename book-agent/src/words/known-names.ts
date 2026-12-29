import { toLetters } from './letters.ts';

/**
 * Characters, toys and brands that belong to a company. Only names that are hardly ever
 * ordinary words, so "Frozen", "Jasmine" and "Aurora" are left out.
 */
const KNOWN_NAMES = [
  // Films and series
  'Aladdin', 'Bambi', 'Cruella', 'Daenerys', 'Darth Vader', 'Dora the Explorer', 'Dumbo', 'Elsa', 'Gandalf', 'Garfield', 'Grogu',
  'Gruffalo', 'Harry Potter', 'Hermione', 'Hogwarts', 'Jedi', 'Lilo', 'Maleficent', 'Mary Poppins', 'Mickey Mouse', 'Minnie Mouse',
  'Minions', 'Moana', 'Mowgli', 'Mufasa', 'Mulan', 'Nemo', 'Olaf', 'Paddington', 'Peppa Pig', 'Pikachu', 'Pocahontas', 'Pokemon',
  'Rapunzel', 'Scooby Doo', 'Shrek', 'Simba', 'Skywalker', 'Snoopy', 'SpongeBob', 'Star Wars', 'Tiana', 'Tinker Bell', 'Totoro',
  'Voldemort', 'Winnie the Pooh', 'Yoda', 'Bluey', 'Paw Patrol', 'Cinderella', 'Donald Duck', 'Goofy', 'Buzz Lightyear', 'Peter Rabbit',
  // Comics and games
  'Avengers', 'Batman', 'Fortnite', 'Hulk', 'Iron Man', 'Minecraft', 'Pac-Man', 'Roblox', 'Spider-Man', 'Superman', 'Super Mario',
  'Tetris', 'Wolverine', 'Wonder Woman', 'Zelda', 'X-Men',
  // Toys and brands
  'Barbie', 'Crayola', 'Disney', 'Hello Kitty', 'Hot Wheels', 'Lego', 'Marvel Comics', 'My Little Pony', 'Nintendo', 'Play-Doh',
  'PlayStation', 'Rubik', 'Scrabble', 'Squishmallows', 'Transformers', 'Xbox', 'Coca-Cola', 'Pepsi', 'Nutella', 'Oreo', 'Starbucks',
  'McDonald', 'Adidas', 'Nike', 'Gucci', 'Ferrari', 'Porsche', 'Tesla', 'Netflix', 'YouTube', 'TikTok', 'Instagram',
];
const byLetters = new Map(KNOWN_NAMES.map((name) => [toLetters(name), name]));

/** The entries that are such a name. Using them is the author's choice, so this is a hint and never an error. */
export function findKnownNames(entries: readonly string[]): string[] {
  return [...new Set(entries.flatMap((entry) => byLetters.get(toLetters(entry)) ?? []))];
}

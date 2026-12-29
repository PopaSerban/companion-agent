// The packages read their files with Node, so the bundle takes the files themselves.
import americanAff from '../../node_modules/dictionary-en/index.aff';
import americanDic from '../../node_modules/dictionary-en/index.dic';
import britishAff from '../../node_modules/dictionary-en-gb/index.aff';
import britishDic from '../../node_modules/dictionary-en-gb/index.dic';
import type { Dictionary } from './dictionaries.node.ts';

export const readDictionaries = async (): Promise<Dictionary[]> => [
  { aff: americanAff, dic: americanDic },
  { aff: britishAff, dic: britishDic },
];

// Built-in public-domain hymns, generated from the Open Hymnal Project by
// tools/importOpenHymnal.ts (see README). Melody is verse 1's soprano line;
// the left hand plays the root (or slash bass) of each chord.
import { HYMNS } from './hymns.generated';
import type { Song } from './types';

export const BUILTIN_SONGS: Song[] = HYMNS;

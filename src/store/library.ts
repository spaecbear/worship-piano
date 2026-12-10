import type { Song } from '../songs/types';
import { loadJson, saveJson } from './jsonStore';

export interface RunRecord {
  songId: string;
  date: string; // ISO
  accuracy: number; // 0..1
  hands: 'right' | 'left' | 'both';
  mode: 'wait' | 'follow';
  tempo: number; // percent of song tempo
}

export const loadLibrary = async () => (await loadJson<Song[]>('library')) ?? [];
export const saveLibrary = (songs: Song[]) => saveJson('library', songs);

export const loadHistory = async () => (await loadJson<RunRecord[]>('history')) ?? [];
export const saveHistory = (runs: RunRecord[]) => saveJson('history', runs);

// Central music library: shapes shared by the admin UI and the server. No server code here.

export const GENRES = ['Rock', 'Pop', 'Folk', 'Band', 'Fusion', 'Hip-hop', 'Classical', 'Electronic', 'Other'] as const;

/** Games that can use songs from the library. Add Beat Tap etc. here when they exist. */
export const LIBRARY_GAMES = [{ id: 'guess-the-song', label: 'Guess the Song' }] as const;
export type LibraryGameId = (typeof LIBRARY_GAMES)[number]['id'];

export const AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg', 'oga', 'flac', 'm4a', 'aac'] as const;
export const ART_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

export type SongStatus = 'processing' | 'ready' | 'failed';
export type ClipStatus = 'processing' | 'ready' | 'approved' | 'failed';

export type AudioMeta = { durationSec: number; codec: string; format: string; bitRate: number; sampleRate: number; channels: number };

export type MusicClip = {
  id: string;
  startSec: number;
  lengthSec: number; // the length the admin chose (preview); gameplay uses renditions
  status: ClipStatus; // ready = generated, waiting for approval
  error?: string;
  renditions: Record<string, string>; // seconds → file name in data/music/clips (random, no song info)
  createdAt: number;
  updatedAt: number;
  approvedAt?: number;
  job?: string; // token of the latest render, so an older render finishing late is ignored
};

export type MusicSong = {
  id: string;
  title: string;
  artist: string;
  genre: string;
  album: string;
  nights: number[]; // concert nights this song belongs to (empty = not tied to a night)
  games: string[]; // game ids allowed to use it
  enabled: boolean;
  popular: boolean; // Easy mode prefers popular songs
  rightsConfirmed: boolean;
  rightsNote: string;
  rightsConfirmedAt?: number;
  status: SongStatus; // processing = probing the upload; failed = unusable file
  processingJob?: string;
  error?: string;
  original: { file: string; name: string; size: number; mime: string };
  artwork?: string; // file name in data/music/art
  meta?: AudioMeta;
  peaks?: number[]; // 0–1, for the waveform preview
  clips: MusicClip[];
  createdAt: number;
  updatedAt: number;
};

/** What the admin API sends: no file names, URLs instead. */
export type AdminSong = Omit<MusicSong, 'original' | 'artwork' | 'clips' | 'processingJob'> & {
  original: { name: string; size: number; mime: string; url: string };
  artworkUrl?: string;
  clips: (Omit<MusicClip, 'renditions'> & { renditions: number[]; previewUrl?: string })[];
  eligibleFor: Record<string, boolean>;
};

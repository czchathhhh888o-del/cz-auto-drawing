export type AspectRatio = '9:16' | '16:9' | '1:1';

export type EditStyle =
  | 'wedding-cinema'
  | 'viral-reels'
  | 'cinematic'
  | 'travel-vlog'
  | 'clean-minimal';

export type TransitionType =
  | 'lightLeak'
  | 'smoothBlur'
  | 'crossfade'
  | 'flash'
  | 'zoomIn'
  | 'slideLeft'
  | 'dipBlack'
  | 'hardCut';

export type ColorGrade =
  | 'wedding-gold'
  | 'natural'
  | 'cinematic'
  | 'warm'
  | 'vibrant'
  | 'noir'
  | 'cool';

export type VisualEffect =
  | 'none'
  | 'film-glow'
  | 'golden-bokeh'
  | 'rose-petals'
  | 'sparkle-mist';

export type SpeedProfile =
  | 'constant'
  | 'slow-mo-drop'
  | 'ramp-in'
  | 'beat-pulse';

export type MusicMood =
  | 'none'
  | 'wedding-strings'
  | 'upbeat-pop'
  | 'lofi-chill'
  | 'cinematic-pulse'
  | 'energetic-beat';

export type CaptionPosition = 'top' | 'center' | 'bottom';

export interface SourceClip {
  id: string;
  name: string;
  url: string;
  file: Blob;
  duration: number;
  width: number;
  height: number;
  keyframes: string[];
  isDemo?: boolean;
}

export interface TimelineSegment {
  id: string;
  sourceClipId: string;
  trimStart: number;
  trimEnd: number;
  speed: number;
  speedProfile: SpeedProfile;
  transitionIn: TransitionType;
  transitionDuration: number;
  colorGrade: ColorGrade;
  visualEffect: VisualEffect;
  caption: string;
  captionPosition: CaptionPosition;
  volume: number;
  directorNote: string;
}

export interface AutoEditPlan {
  projectTitle: string;
  summary: string;
  recommendedMusic: MusicMood;
  segments: TimelineSegment[];
}

export type UILanguage = 'hi' | 'ur' | 'en';

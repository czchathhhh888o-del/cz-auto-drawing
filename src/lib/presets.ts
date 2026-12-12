import type { CropBox, VectorizeOptions } from './strokeVectorizer';
import lionInkImg from '../assets/images/specimen_lion_ink_1796721507125.jpg';
import tigerInkImg from '../assets/images/realistic_tiger_ink_1796761054962.jpg';
import wolfInkImg from '../assets/images/realistic_wolf_ink_1796761055858.jpg';
import eagleInkImg from '../assets/images/realistic_eagle_ink_1796761055154.jpg';
import portraitInkImg from '../assets/images/realistic_portrait_ink_1796761055951.jpg';
import roseBotanicalImg from '../assets/images/specimen_rose_botanical_1796721508465.jpg';
import owlInkImg from '../assets/images/specimen_owl_geometric_1796721510105.jpg';
import castleInkImg from '../assets/images/realistic_castle_ink_1796761055798.jpg';
import dragonInkImg from '../assets/images/realistic_dragon_ink_1796761055654.jpg';

export type SpecimenCategory =
  | 'Wildlife'
  | 'Portraits'
  | 'Botanical'
  | 'Architecture'
  | 'Mythical';

export interface SpecimenArtwork {
  id: string;
  title: string;
  subtitle: string;
  category: SpecimenCategory;
  src: string;
  isMasterwork: boolean;
  cropBox?: CropBox;
  recommendedOptions: VectorizeOptions;
}

export const SPECIMEN_ARTWORKS: SpecimenArtwork[] = [
  {
    id: 'lion-ink',
    title: 'Lion Engraving',
    subtitle: 'Royal mane & piercing gaze',
    category: 'Wildlife',
    src: lionInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 180,
      detail: 5,
      invert: false,
      maxStrokes: 4000,
    },
  },
  {
    id: 'tiger-ink',
    title: 'Bengal Tiger',
    subtitle: 'Fine striped coat & whiskers',
    category: 'Wildlife',
    src: tigerInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 178,
      detail: 5,
      invert: false,
      maxStrokes: 4200,
    },
  },
  {
    id: 'wolf-ink',
    title: 'Timber Wolf',
    subtitle: 'Layered Arctic fur profile',
    category: 'Wildlife',
    src: wolfInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 182,
      detail: 5,
      invert: false,
      maxStrokes: 4000,
    },
  },
  {
    id: 'eagle-ink',
    title: 'Bald Eagle',
    subtitle: 'Sweeping feathered wings',
    category: 'Wildlife',
    src: eagleInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 180,
      detail: 5,
      invert: false,
      maxStrokes: 4200,
    },
  },
  {
    id: 'portrait-ink',
    title: 'Classical Portrait',
    subtitle: 'Renaissance ink & drape study',
    category: 'Portraits',
    src: portraitInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 184,
      detail: 5,
      invert: false,
      maxStrokes: 3800,
    },
  },
  {
    id: 'rose-botanical',
    title: 'Botanical Rose',
    subtitle: 'Etched petals & veined leaves',
    category: 'Botanical',
    src: roseBotanicalImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 184,
      detail: 5,
      invert: false,
      maxStrokes: 3600,
    },
  },
  {
    id: 'owl-ink',
    title: 'Horned Owl',
    subtitle: 'Intricate plumage & talons',
    category: 'Wildlife',
    src: owlInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 176,
      detail: 5,
      invert: false,
      maxStrokes: 4200,
    },
  },
  {
    id: 'castle-ink',
    title: 'Alpine Fortress',
    subtitle: 'Stone towers, bridge & falls',
    category: 'Architecture',
    src: castleInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 182,
      detail: 5,
      invert: false,
      maxStrokes: 4400,
    },
  },
  {
    id: 'dragon-ink',
    title: 'Imperial Dragon',
    subtitle: 'Horned scales & wing membrane',
    category: 'Mythical',
    src: dragonInkImg,
    isMasterwork: true,
    recommendedOptions: {
      mode: 'line-art',
      threshold: 180,
      detail: 5,
      invert: false,
      maxStrokes: 4400,
    },
  },
  // High-precision close-up facial & focal studies
  {
    id: 'lion-gaze',
    title: 'Lion Eyes & Nose Study',
    subtitle: 'Close-up facial fur engraving',
    category: 'Wildlife',
    src: lionInkImg,
    isMasterwork: false,
    cropBox: { x: 0.22, y: 0.16, size: 0.56 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 182,
      detail: 5,
      invert: false,
      maxStrokes: 3800,
    },
  },
  {
    id: 'tiger-stripes',
    title: 'Tiger Gaze & Whiskers',
    subtitle: 'Ultra-sharp brow & whisker study',
    category: 'Wildlife',
    src: tigerInkImg,
    isMasterwork: false,
    cropBox: { x: 0.2, y: 0.14, size: 0.6 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 180,
      detail: 5,
      invert: false,
      maxStrokes: 3900,
    },
  },
  {
    id: 'wolf-muzzle',
    title: 'Wolf Profile & Eye Study',
    subtitle: 'Close-up directional coat strokes',
    category: 'Wildlife',
    src: wolfInkImg,
    isMasterwork: false,
    cropBox: { x: 0.16, y: 0.15, size: 0.64 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 184,
      detail: 5,
      invert: false,
      maxStrokes: 3800,
    },
  },
  {
    id: 'eagle-crest',
    title: 'Eagle Crest & Beak',
    subtitle: 'Sharp head & plumage study',
    category: 'Wildlife',
    src: eagleInkImg,
    isMasterwork: false,
    cropBox: { x: 0.24, y: 0.08, size: 0.52 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 182,
      detail: 5,
      invert: false,
      maxStrokes: 3700,
    },
  },
  {
    id: 'portrait-face',
    title: 'Chiaroscuro Face Study',
    subtitle: 'Classical eyes & curls close-up',
    category: 'Portraits',
    src: portraitInkImg,
    isMasterwork: false,
    cropBox: { x: 0.22, y: 0.08, size: 0.54 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 186,
      detail: 5,
      invert: false,
      maxStrokes: 3600,
    },
  },
  {
    id: 'rose-heart',
    title: 'Rose Bloom Core',
    subtitle: 'Detailed inner petal spirals',
    category: 'Botanical',
    src: roseBotanicalImg,
    isMasterwork: false,
    cropBox: { x: 0.2, y: 0.08, size: 0.58 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 186,
      detail: 5,
      invert: false,
      maxStrokes: 3500,
    },
  },
  {
    id: 'owl-eyes',
    title: 'Owl Eyes & Tuft Study',
    subtitle: 'Symmetric feather stippling',
    category: 'Wildlife',
    src: owlInkImg,
    isMasterwork: false,
    cropBox: { x: 0.2, y: 0.12, size: 0.6 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 178,
      detail: 5,
      invert: false,
      maxStrokes: 3800,
    },
  },
  {
    id: 'castle-keep',
    title: 'Fortress Keep & Bridge',
    subtitle: 'Masonry arches & spire close-up',
    category: 'Architecture',
    src: castleInkImg,
    isMasterwork: false,
    cropBox: { x: 0.18, y: 0.12, size: 0.62 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 184,
      detail: 5,
      invert: false,
      maxStrokes: 4000,
    },
  },
  {
    id: 'dragon-crest',
    title: 'Dragon Horned Head',
    subtitle: 'Scales, fangs & brow plate',
    category: 'Mythical',
    src: dragonInkImg,
    isMasterwork: false,
    cropBox: { x: 0.18, y: 0.1, size: 0.6 },
    recommendedOptions: {
      mode: 'line-art',
      threshold: 182,
      detail: 5,
      invert: false,
      maxStrokes: 4000,
    },
  },
];

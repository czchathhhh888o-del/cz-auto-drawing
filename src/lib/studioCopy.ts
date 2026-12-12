import type { UILanguage } from '../types/video';

export interface StudioCopy {
  brand: string;
  navClips: string;
  navDirector: string;
  navPreview: string;
  navTimeline: string;
  ctaExportHeader: string;
  ctaAutoEditHeader: string;
  workspaceSubtitle: string;
  clipsLabel: string;
  durationLabel: string;
  dropTitle: string;
  dropSubtitle: string;
  addClipsBtn: string;
  demoClipsBtn: string;
  generatingDemo: string;
  clearAllBtn: string;
  directorHeading: string;
  styleLabel: string;
  promptPlaceholder: string;
  autoEditBtn: string;
  analyzingBtn: string;
  quickMergeBtn: string;
  directorSummaryLabel: string;
  previewHeading: string;
  emptyPreviewTitle: string;
  emptyPreviewBody: string;
  musicLabel: string;
  uploadAudioBtn: string;
  musicVolLabel: string;
  exportBtn: string;
  exportingBtn: string;
  cancelExportBtn: string;
  downloadReadyTitle: string;
  downloadBtn: string;
  timelineHeading: string;
  timelineEmpty: string;
  inspectorHeading: string;
  moveLeft: string;
  moveRight: string;
  trimStart: string;
  trimEnd: string;
  speed: string;
  speedProfile: string;
  transition: string;
  colorGrade: string;
  visualEffect: string;
  captionText: string;
  captionPlaceholder: string;
  captionPos: string;
  clipVolume: string;
  removeSeg: string;
  restoreAll: string;
  styles: {
    'wedding-cinema': { title: string; desc: string };
    'viral-reels': { title: string; desc: string };
    cinematic: { title: string; desc: string };
    'travel-vlog': { title: string; desc: string };
    'clean-minimal': { title: string; desc: string };
  };
  musicOptions: {
    none: string;
    'wedding-strings': string;
    'upbeat-pop': string;
    'lofi-chill': string;
    'cinematic-pulse': string;
    'energetic-beat': string;
  };
}

export const STUDIO_COPY: Record<UILanguage, StudioCopy> = {
  hi: {
    brand: 'ClipCraft Studio',
    navClips: 'क्लिप्स',
    navDirector: 'ऑटो एडिट',
    navPreview: 'प्रीव्यू',
    navTimeline: 'टाइमलाइन',
    ctaExportHeader: 'वीडियो एक्सपोर्ट करें',
    ctaAutoEditHeader: 'खुद एडिट करें',
    workspaceSubtitle:
      'बारात, वलीमा या कोई भी छोटी क्लिप्स डालें — AI खुद से स्मूथ और रियलिस्टिक फिल्म बनाएगा',
    clipsLabel: 'क्लिप्स',
    durationLabel: 'कुल समय',
    dropTitle: 'अपनी शादी (बारात / वलीमा) की क्लिप्स यहाँ डालें',
    dropSubtitle: 'MP4, WebM, MOV सपोर्ट · एक साथ कई वीडियो क्लिप्स चुनें',
    addClipsBtn: 'क्लिप्स चुनें',
    demoClipsBtn: 'शादी की 4 डेमो क्लिप्स आज़माएं',
    generatingDemo: 'डेमो क्लिप्स बन रही हैं...',
    clearAllBtn: 'सभी हटाएं',
    directorHeading: 'AI ऑटो वेडिंग डायरेक्टर',
    styleLabel: 'वीडियो स्टाइल चुनें',
    promptPlaceholder:
      'अपनी पसंद लिखें (जैसे: "बारात और वलीमे को स्मूथ ट्रांज़िशन, गोल्डन इफेक्ट और खूबसूरत लुक में जोड़ें")',
    autoEditBtn: 'सब कुछ खुद से ब्यूटीफुल एडिट करें',
    analyzingBtn: 'AI वीडियो देख रहा है...',
    quickMergeBtn: 'प्रो ऑटो प्रीसेट',
    directorSummaryLabel: 'डायरेक्टर नोट',
    previewHeading: 'लाइव वीडियो प्रीव्यू',
    emptyPreviewTitle: 'अभी कोई क्लिप नहीं जोड़ी गई',
    emptyPreviewBody:
      'अपनी बारात और वलीमे की क्लिप्स अपलोड करें या "शादी की 4 डेमो क्लिप्स आज़माएं" दबाएं, फिर एक क्लिक में पूरा एडिट देखें।',
    musicLabel: 'बैकग्राउंड म्यूज़िक',
    uploadAudioBtn: 'अपना गाना डालें',
    musicVolLabel: 'म्यूज़िक आवाज़',
    exportBtn: 'फुल एचडी वीडियो सेव करें',
    exportingBtn: 'वीडियो तैयार हो रही है',
    cancelExportBtn: 'रोकें',
    downloadReadyTitle: 'आपकी खूबसूरत एडिट की हुई वीडियो तैयार है',
    downloadBtn: 'वीडियो डाउनलोड करें',
    timelineHeading: 'कम्बाइंड वीडियो टाइमलाइन',
    timelineEmpty: 'क्लिप्स जोड़ने के बाद आपकी पूरी वीडियो टाइमलाइन यहाँ दिखेगी।',
    inspectorHeading: 'क्लिप इफेक्ट व सेटिंग्स',
    moveLeft: 'पीछे करें',
    moveRight: 'आगे करें',
    trimStart: 'शुरू कट',
    trimEnd: 'आखिर कट',
    speed: 'स्पीड',
    speedProfile: 'स्पीड कर्व (Slow-Mo)',
    transition: 'स्मूथ ट्रांज़िशन',
    colorGrade: 'कलर लुक',
    visualEffect: 'रियलिस्टिक इफेक्ट',
    captionText: 'स्क्रीन टेक्स्ट',
    captionPlaceholder: 'जैसे: बारात का शाही स्वागत...',
    captionPos: 'जगह',
    clipVolume: 'क्लिप आवाज़',
    removeSeg: 'हटाएं',
    restoreAll: 'सभी क्लिप्स वापस लाएं',
    styles: {
      'wedding-cinema': {
        title: 'शादी / बारात और वलीमा',
        desc: 'गोल्डन इफेक्ट, गुलाब की पंखुड़ियां व स्मूथ फिल्म लुक',
      },
      'viral-reels': { title: 'वायरल रील्स', desc: 'तेज़ कट्स और मॉडर्न टेक्स्ट' },
      cinematic: { title: 'सिनेमैटिक फिल्म', desc: 'स्मूथ डिज़ॉल्व और गहरा रंग' },
      'travel-vlog': { title: 'व्लॉग व इवेंट', desc: 'वॉर्म रंग और हल्की रफ़्तार' },
      'clean-minimal': { title: 'क्लीन सिंपल', desc: 'साफ़ कट्स और नेचुरल रंग' },
    },
    musicOptions: {
      none: 'म्यूज़िक बंद',
      'wedding-strings': 'रॉयल वेडिंग स्ट्रिंग्स',
      'upbeat-pop': 'अपबीट पॉप',
      'lofi-chill': 'सॉफ्ट लो-फाई',
      'cinematic-pulse': 'सिनेमैटिक धुन',
      'energetic-beat': 'एनर्जेटिक बीट',
    },
  },
  ur: {
    brand: 'ClipCraft Studio',
    navClips: 'Clips',
    navDirector: 'Auto Edit',
    navPreview: 'Preview',
    navTimeline: 'Timeline',
    ctaExportHeader: 'Video Export Karein',
    ctaAutoEditHeader: 'Khud Edit Karein',
    workspaceSubtitle:
      'Baraat, Walima ya koi bhi choti clips daalein — AI sab ko smooth aur realistic film banayega',
    clipsLabel: 'clips',
    durationLabel: 'kul waqt',
    dropTitle: 'Apni shaadi (Baraat / Walima) ki clips yahan daalein',
    dropSubtitle: 'MP4, WebM, MOV support · Ek sath jitni chahein clips chunein',
    addClipsBtn: 'Clips Chunein',
    demoClipsBtn: 'Shaadi Ki 4 Demo Clips',
    generatingDemo: 'Demo clips ban rahi hain...',
    clearAllBtn: 'Sab Hatayein',
    directorHeading: 'AI Auto Wedding Director',
    styleLabel: 'Editing Andaaz Chunein',
    promptPlaceholder:
      'Optional hidayat likhein (e.g. "Baraat aur Walima ko smooth transition aur golden glow ke sath joro")',
    autoEditBtn: 'Sab Ko Khud Beautiful Edit Karo',
    analyzingBtn: 'AI Clips Dekh Raha Hai...',
    quickMergeBtn: 'Pro Auto Preset',
    directorSummaryLabel: 'Director Note',
    previewHeading: 'Live Montage Preview',
    emptyPreviewTitle: 'Abhi koi clip add nahi hui',
    emptyPreviewBody:
      'Apni Baraat aur Walima ki clips upload karein ya "Shaadi Ki 4 Demo Clips" dabayein, phir ek click mein smooth edit dekhein.',
    musicLabel: 'Background Music',
    uploadAudioBtn: 'Apna Song Daalein',
    musicVolLabel: 'Music Awaz',
    exportBtn: 'Final Video Export Karein',
    exportingBtn: 'Video Ban Rahi Hai',
    cancelExportBtn: 'Rokein',
    downloadReadyTitle: 'Aapki khubsurat edited video tayyar hai',
    downloadBtn: 'Video Download Karein',
    timelineHeading: 'Combined Sequence Timeline',
    timelineEmpty: 'Clips add karne ke baad timeline yahan nazar aayegi.',
    inspectorHeading: 'Clip Effect & Settings',
    moveLeft: 'Peechay Karein',
    moveRight: 'Aagay Karein',
    trimStart: 'Shuru Cut',
    trimEnd: 'Aakhir Cut',
    speed: 'Raftaar',
    speedProfile: 'Slow-Mo Style',
    transition: 'Smooth Transition',
    colorGrade: 'Color Look',
    visualEffect: 'Realistic Effect',
    captionText: 'Screen Text',
    captionPlaceholder: 'Clip par text likhein...',
    captionPos: 'Jagah',
    clipVolume: 'Clip Awaz',
    removeSeg: 'Hatayein',
    restoreAll: 'Sab Clips Wapas Laayein',
    styles: {
      'wedding-cinema': {
        title: 'Shaadi / Baraat & Walima',
        desc: 'Golden bokeh, rose petals aur silky smooth film',
      },
      'viral-reels': { title: 'Viral Reels', desc: 'Tez cuts, zoom aur punchy text' },
      cinematic: { title: 'Cinematic', desc: 'Smooth crossfade aur filmic look' },
      'travel-vlog': { title: 'Travel Vlog', desc: 'Warm rang aur upbeat flow' },
      'clean-minimal': { title: 'Clean Simple', desc: 'Saaf cuts aur natural rang' },
    },
    musicOptions: {
      none: 'Music Band',
      'wedding-strings': 'Royal Wedding Strings',
      'upbeat-pop': 'Upbeat Pop',
      'lofi-chill': 'Lo-Fi Chill',
      'cinematic-pulse': 'Cinematic Pulse',
      'energetic-beat': 'Energetic Beat',
    },
  },
  en: {
    brand: 'ClipCraft Studio',
    navClips: 'Clips',
    navDirector: 'Auto Edit',
    navPreview: 'Preview',
    navTimeline: 'Timeline',
    ctaExportHeader: 'Export Video',
    ctaAutoEditHeader: 'Auto-Edit All',
    workspaceSubtitle:
      'Drop Baraat, Walima, or short clips — AI arranges, smooths, and grades them into one film',
    clipsLabel: 'clips',
    durationLabel: 'total',
    dropTitle: 'Drop your wedding or short video clips here',
    dropSubtitle: 'Supports MP4, WebM, MOV · Select multiple clips at once',
    addClipsBtn: 'Add Video Clips',
    demoClipsBtn: 'Try 4 Wedding Demo Clips',
    generatingDemo: 'Generating demo clips...',
    clearAllBtn: 'Clear All',
    directorHeading: 'AI Auto-Edit Director',
    styleLabel: 'Editing Style',
    promptPlaceholder:
      'Optional direction (e.g. "Combine Baraat and Walima with smooth light-leak transitions and warm glow")',
    autoEditBtn: 'Auto-Edit Everything Beautifully',
    analyzingBtn: 'Analyzing Clips...',
    quickMergeBtn: 'Pro Auto Preset',
    directorSummaryLabel: 'Director Summary',
    previewHeading: 'Live Montage Preview',
    emptyPreviewTitle: 'No clips in timeline yet',
    emptyPreviewBody:
      'Upload your Baraat & Walima clips or click "Try 4 Wedding Demo Clips", then run Auto-Edit to watch your film come together.',
    musicLabel: 'Backing Music',
    uploadAudioBtn: 'Custom Audio',
    musicVolLabel: 'Music Level',
    exportBtn: 'Export Final Video',
    exportingBtn: 'Rendering Video',
    cancelExportBtn: 'Cancel',
    downloadReadyTitle: 'Your edited film is ready',
    downloadBtn: 'Download Video',
    timelineHeading: 'Combined Sequence Timeline',
    timelineEmpty: 'Your combined clip sequence will appear here once clips are loaded.',
    inspectorHeading: 'Clip & Effect Adjustment',
    moveLeft: 'Move Earlier',
    moveRight: 'Move Later',
    trimStart: 'Trim In',
    trimEnd: 'Trim Out',
    speed: 'Base Speed',
    speedProfile: 'Speed Ramp (Slow-Mo)',
    transition: 'Smooth Transition',
    colorGrade: 'Color Grade',
    visualEffect: 'Realistic Effect',
    captionText: 'Overlay Text',
    captionPlaceholder: 'Optional on-screen caption...',
    captionPos: 'Position',
    clipVolume: 'Clip Audio',
    removeSeg: 'Remove Clip',
    restoreAll: 'Reset Sequence',
    styles: {
      'wedding-cinema': {
        title: 'Wedding Film (Baraat & Walima)',
        desc: 'Golden glow, petals, bokeh & silky transitions',
      },
      'viral-reels': { title: 'Viral Reels', desc: 'Snappy cuts, zoom & kinetic text' },
      cinematic: { title: 'Cinematic', desc: 'Smooth dissolves & filmic grade' },
      'travel-vlog': { title: 'Travel Vlog', desc: 'Warm palette & upbeat pacing' },
      'clean-minimal': { title: 'Clean Minimal', desc: 'Crisp cuts & natural color' },
    },
    musicOptions: {
      none: 'No Music',
      'wedding-strings': 'Royal Wedding Strings',
      'upbeat-pop': 'Upbeat Pop',
      'lofi-chill': 'Lo-Fi Chill',
      'cinematic-pulse': 'Cinematic Pulse',
      'energetic-beat': 'Energetic Beat',
    },
  },
};

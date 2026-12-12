import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Eraser,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Search,
  Star,
  Type,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  type SavedArtwork,
  deleteSavedArtwork,
  loadFavoriteIds,
  loadSavedArtworks,
  saveCustomArtwork,
  toggleFavoriteId,
} from '../lib/favoritesStore';
import {
  SPECIMEN_ARTWORKS,
  type SpecimenArtwork,
  type SpecimenCategory,
} from '../lib/presets';
import {
  type CropBox,
  DEFAULT_IMAGE_PREP,
  type ImagePrepOptions,
  type NormPoint,
  type Stroke,
  type VectorizeMode,
  type VectorizeOptions,
  autoTuneImageElement,
  extractImageElementRgba,
  summarizeStrokes,
  vectorizeImageElement,
  vectorizeTextToStrokes,
} from '../lib/strokeVectorizer';
import type { WorkerRequest, WorkerResponse } from '../lib/vectorizerWorker';
import { COPY } from '../lib/i18n';
import { FeatureToolboxPanel, type FloatingScale } from './FeatureToolboxPanel';

export type BuilderTab = 'image' | 'text' | 'presets' | 'freehand';

interface DrawingBuilderPanelProps {
  strokes: Stroke[];
  strokeColors?: string[];
  onUpdateStrokes: (strokes: Stroke[], colors?: string[]) => void;
  speedMode: number;
  penColor: string;
  onChangePenColor: (hex: string) => void;
  multiColorEnabled: boolean;
  onToggleMultiColor: (next: boolean) => void;
  roundTimerSec: number;
  onChangeRoundTimer: (sec: number) => void;
  parallelLines: 1 | 2 | 3;
  onChangeParallelLines: (lines: 1 | 2 | 3) => void;
  hudScale: FloatingScale;
  onChangeHudScale: (scale: FloatingScale) => void;
  hudOpacity: number;
  onChangeHudOpacity: (opacity: number) => void;
  hudCompact: boolean;
  onChangeHudCompact: (compact: boolean) => void;
}

const INK_SWATCHES = ['#0F172A', '#DC2626', '#2563EB', '#16A34A', '#D97706', '#7C3AED'];

const LIBRARY_CATEGORIES: Array<'All' | 'Favorites' | SpecimenCategory> = [
  'All',
  'Favorites',
  'Wildlife',
  'Portraits',
  'Botanical',
  'Architecture',
  'Mythical',
];

const CroppedArtworkThumb: React.FC<{
  src: string;
  alt: string;
  cropBox?: CropBox;
  onError?: () => void;
}> = ({ src, alt, cropBox, onError }) => {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!cropBox) return;
    const canvas = thumbRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const nw = img.naturalWidth || img.width;
      const nh = img.naturalHeight || img.height;
      const sx = Math.max(0, Math.min(nw - 16, Math.round(cropBox.x * nw)));
      const sy = Math.max(0, Math.min(nh - 16, Math.round(cropBox.y * nh)));
      const sw = Math.max(16, Math.min(nw - sx, Math.round(cropBox.size * nw)));
      const sh = Math.max(16, Math.min(nh - sy, Math.round(cropBox.size * nh)));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    };
    if (onError) img.onerror = onError;
    img.src = src;
  }, [src, cropBox, onError]);

  if (!cropBox) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={onError}
        className="w-full h-full object-contain bg-white"
      />
    );
  }

  return <canvas ref={thumbRef} width={240} height={240} className="w-full h-full bg-white" />;
};

export const DrawingBuilderPanel: React.FC<DrawingBuilderPanelProps> = ({
  strokes,
  strokeColors,
  onUpdateStrokes,
  speedMode,
  penColor,
  onChangePenColor,
  multiColorEnabled,
  onToggleMultiColor,
  roundTimerSec,
  onChangeRoundTimer,
  parallelLines,
  onChangeParallelLines,
  hudScale,
  onChangeHudScale,
  hudOpacity,
  onChangeHudOpacity,
  hudCompact,
  onChangeHudCompact,
}) => {
  const t = COPY;
  const [activeTab, setActiveTab] = useState<BuilderTab>('image');

  // Image vectorizer state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [loadedImgPreview, setLoadedImgPreview] = useState<string | null>(null);
  const [loadedCropBox, setLoadedCropBox] = useState<CropBox | undefined>(undefined);
  const [selectedSpecimenId, setSelectedSpecimenId] = useState<string | null>('lion-ink');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [vecMode, setVecMode] = useState<VectorizeMode>('line-art');
  const [threshold, setThreshold] = useState(172);
  const [detail, setDetail] = useState(5);
  const [maxStrokes, setMaxStrokes] = useState(4000);
  const [invert, setInvert] = useState(false);
  const [autoTune, setAutoTune] = useState(true);
  const [isVectorizing, setIsVectorizing] = useState(false);
  const [imagePrep, setImagePrep] = useState<ImagePrepOptions>(DEFAULT_IMAGE_PREP);

  // Realistic Gallery filter & favorites state
  const [libCategory, setLibCategory] = useState<string>('All');
  const [libSearch, setLibSearch] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIds());
  const [savedArtworks, setSavedArtworks] = useState<SavedArtwork[]>(() => loadSavedArtworks());

  const workerRef = useRef<Worker | null>(null);
  const latestReqIdRef = useRef(0);
  const cachedRgbaRef = useRef<{
    img: HTMLImageElement;
    detail: number;
    prepKey: string;
    cropKey: string;
    data: Uint8ClampedArray;
    width: number;
    height: number;
  } | null>(null);
  const uploadedBlobUrlRef = useRef<string | null>(null);
  const onUpdateRef = useRef(onUpdateStrokes);
  onUpdateRef.current = onUpdateStrokes;

  // Initialize background Web Worker once so heavy 640px vectorization never freezes UI
  useEffect(() => {
    try {
      const w = new Worker(new URL('../lib/vectorizerWorker.ts', import.meta.url), {
        type: 'module',
      });
      w.onmessage = (e: MessageEvent<WorkerResponse>) => {
        if (e.data.id !== latestReqIdRef.current) return;
        setIsVectorizing(false);
        onUpdateRef.current(e.data.result.strokes, e.data.result.colors);
      };
      w.onerror = () => {
        setIsVectorizing(false);
      };
      workerRef.current = w;
      return () => {
        w.terminate();
        workerRef.current = null;
        if (uploadedBlobUrlRef.current) {
          URL.revokeObjectURL(uploadedBlobUrlRef.current);
          uploadedBlobUrlRef.current = null;
        }
      };
    } catch {
      workerRef.current = null;
      return undefined;
    }
  }, []);

  const applyVectorOptions = useCallback((opts: VectorizeOptions) => {
    setVecMode(opts.mode);
    setThreshold(opts.threshold);
    setDetail(opts.detail);
    setInvert(opts.invert);
    setMaxStrokes(opts.maxStrokes);
  }, []);

  const loadSpecimen = useCallback(
    (specimen: SpecimenArtwork) => {
      setSelectedSpecimenId(specimen.id);
      setLoadedCropBox(specimen.cropBox);
      setAutoTune(true);
      const img = new Image();
      img.onload = () => {
        const tuned = autoTuneImageElement(img, imagePrep, specimen.cropBox);
        applyVectorOptions({
          ...tuned,
          threshold: specimen.recommendedOptions.threshold,
          maxStrokes: specimen.recommendedOptions.maxStrokes,
        });
        setLoadedImage(img);
        setLoadedImgPreview(specimen.src);
      };
      img.src = specimen.src;
    },
    [applyVectorOptions, imagePrep]
  );

  // Load initial high-detail Lion Engraving specimen on startup
  useEffect(() => {
    if (!loadedImage && SPECIMEN_ARTWORKS.length > 0) {
      loadSpecimen(SPECIMEN_ARTWORKS[0]);
    }
  }, [loadedImage, loadSpecimen]);

  // Text vectorizer state
  const [textInput, setTextInput] = useState('CZ Studio');
  const [textFont, setTextFont] = useState<'sans' | 'serif' | 'mono'>('sans');
  const [textBold, setTextBold] = useState(true);
  const [textFilled, setTextFilled] = useState(false);

  // Freehand pad state
  const padRef = useRef<HTMLCanvasElement | null>(null);
  const [freehandStrokes, setFreehandStrokes] = useState<Stroke[]>([]);
  const activeFreehandRef = useRef<Stroke | null>(null);

  const prepKey = useMemo(
    () =>
      imagePrep.enabled
        ? `${imagePrep.rotateDeg}_${imagePrep.flipH ? 1 : 0}_${imagePrep.flipV ? 1 : 0}_${imagePrep.cropZoom}_${imagePrep.removeBg ? 1 : 0}_${imagePrep.contrastBoost ? 1 : 0}`
        : 'off',
    [imagePrep]
  );

  const handleChangeImagePrep = useCallback(
    (nextPrep: ImagePrepOptions) => {
      setImagePrep(nextPrep);
      if (autoTune && loadedImage) {
        applyVectorOptions(autoTuneImageElement(loadedImage, nextPrep, loadedCropBox));
      }
    },
    [autoTune, loadedImage, loadedCropBox, applyVectorOptions]
  );

  const cropKey = useMemo(
    () => (loadedCropBox ? `${loadedCropBox.x}_${loadedCropBox.y}_${loadedCropBox.size}` : 'full'),
    [loadedCropBox]
  );

  // Re-run image vectorization asynchronously via Web Worker with cached RGBA buffer
  useEffect(() => {
    if ((activeTab !== 'image' && activeTab !== 'presets') || !loadedImage) return;

    setIsVectorizing(true);
    const reqId = ++latestReqIdRef.current;

    const timer = window.setTimeout(() => {
      if (reqId !== latestReqIdRef.current) return;
      const options: VectorizeOptions = {
        mode: vecMode,
        threshold,
        detail,
        invert,
        maxStrokes,
        multiColor: multiColorEnabled,
      };

      const worker = workerRef.current;
      if (worker) {
        let cached = cachedRgbaRef.current;
        if (
          !cached ||
          cached.img !== loadedImage ||
          cached.detail !== detail ||
          cached.prepKey !== prepKey ||
          cached.cropKey !== cropKey
        ) {
          const buf = extractImageElementRgba(loadedImage, detail, imagePrep, loadedCropBox);
          if (!buf) {
            setIsVectorizing(false);
            return;
          }
          cached = {
            img: loadedImage,
            detail,
            prepKey,
            cropKey,
            data: buf.data,
            width: buf.width,
            height: buf.height,
          };
          cachedRgbaRef.current = cached;
        }

        const copy = cached.data.slice();
        const payload: WorkerRequest = {
          id: reqId,
          pixels: copy.buffer,
          width: cached.width,
          height: cached.height,
          options,
        };
        if (copy.buffer instanceof ArrayBuffer) {
          worker.postMessage(payload, [copy.buffer]);
        } else {
          worker.postMessage(payload);
        }
      } else {
        const res = vectorizeImageElement(loadedImage, options, imagePrep, loadedCropBox);
        if (reqId === latestReqIdRef.current) {
          setIsVectorizing(false);
          onUpdateRef.current(res.strokes, res.colors);
        }
      }
    }, 12);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    activeTab,
    loadedImage,
    loadedCropBox,
    cropKey,
    vecMode,
    threshold,
    detail,
    invert,
    maxStrokes,
    multiColorEnabled,
    imagePrep,
    prepKey,
  ]);

  // Re-run text vectorization when text tab is active
  useEffect(() => {
    if (activeTab !== 'text') return;
    const timer = window.setTimeout(() => {
      const res = vectorizeTextToStrokes(textInput, {
        bold: textBold,
        fontFamily: textFont,
        filled: textFilled,
        detail,
      });
      onUpdateRef.current(res.strokes);
    }, 35);
    return () => window.clearTimeout(timer);
  }, [activeTab, textInput, textBold, textFont, textFilled, detail]);

  // Redraw freehand canvas preview
  useEffect(() => {
    const canvas = padRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of freehandStrokes) {
      if (s.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(s[0][0] * canvas.width, s[0][1] * canvas.height);
      for (let i = 1; i < s.length; i++) {
        ctx.lineTo(s[i][0] * canvas.width, s[i][1] * canvas.height);
      }
      ctx.stroke();
    }
  }, [freehandStrokes, penColor, activeTab]);

  const handleImageFile = (file: File) => {
    setSelectedSpecimenId(null);
    setLoadedCropBox(undefined);
    setAutoTune(true);
    setInvert(false);
    setIsVectorizing(true);

    const loadFromSrc = (src: string, isBlob: boolean) => {
      const img = new Image();
      img.onload = () => {
        applyVectorOptions(autoTuneImageElement(img, imagePrep));
        setLoadedImage(img);
        setLoadedImgPreview(src);
      };
      img.onerror = () => {
        if (isBlob) {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              loadFromSrc(reader.result, false);
            } else {
              setIsVectorizing(false);
            }
          };
          reader.onerror = () => setIsVectorizing(false);
          reader.readAsDataURL(file);
        } else {
          setIsVectorizing(false);
        }
      };
      img.src = src;
    };

    const objectUrl = URL.createObjectURL(file);
    if (uploadedBlobUrlRef.current) {
      URL.revokeObjectURL(uploadedBlobUrlRef.current);
    }
    uploadedBlobUrlRef.current = objectUrl;
    loadFromSrc(objectUrl, true);
  };

  const handleEnableAutoTune = () => {
    setAutoTune(true);
    if (loadedImage) {
      applyVectorOptions(autoTuneImageElement(loadedImage, imagePrep, loadedCropBox));
      return;
    }
    if (selectedSpecimenId) {
      const found = SPECIMEN_ARTWORKS.find((s) => s.id === selectedSpecimenId);
      if (found) {
        applyVectorOptions(found.recommendedOptions);
      }
    }
  };

  const getPadPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    ];
  };

  const handlePadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPadPoint(e);
    activeFreehandRef.current = [pt];
    setFreehandStrokes((prev) => [...prev, [pt]]);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeFreehandRef.current) return;
    const pt = getPadPoint(e);
    const prevPts = activeFreehandRef.current;
    const last = prevPts[prevPts.length - 1];
    if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 0.008) return;
    const updated = [...prevPts, pt];
    activeFreehandRef.current = updated;
    setFreehandStrokes((prev) => {
      const copy = prev.slice(0, -1);
      copy.push(updated);
      return copy;
    });
  };

  const handlePadUp = () => {
    if (!activeFreehandRef.current) return;
    activeFreehandRef.current = null;
    const valid = freehandStrokes.filter((s) => s.length >= 2);
    onUpdateStrokes(valid);
  };

  const masterworkSpecimens = useMemo(
    () => SPECIMEN_ARTWORKS.filter((item) => item.isMasterwork),
    []
  );

  const filteredGallery = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return SPECIMEN_ARTWORKS.filter((item) => {
      if (libCategory === 'Favorites' && !favoriteIds.includes(item.id)) return false;
      if (libCategory !== 'All' && libCategory !== 'Favorites' && item.category !== libCategory) {
        return false;
      }
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.subtitle.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [libCategory, libSearch, favoriteIds]);

  const activeColorCount = useMemo(() => {
    if (!strokeColors || strokeColors.length === 0) return 1;
    return new Set(strokeColors).size;
  }, [strokeColors]);

  const stats = useMemo(
    () =>
      summarizeStrokes(
        strokes,
        speedMode === 2 ? 2.4 : speedMode === 1 ? 1.35 : 0.75,
        roundTimerSec
      ),
    [strokes, speedMode, roundTimerSec]
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Segmented Source Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
        {(
          [
            { id: 'image', label: t.tabImage, icon: ImageIcon },
            { id: 'presets', label: t.tabPresets, icon: LayoutGrid },
            { id: 'text', label: t.tabText, icon: Type },
            { id: 'freehand', label: t.tabFreehand, icon: Brush },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (item.id === 'freehand') {
                  onUpdateStrokes(freehandStrokes.filter((s) => s.length >= 2));
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'image' && (
        <div className="flex flex-col gap-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImageFile(f);
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-xl border border-dashed border-slate-300 hover:border-[#2563EB] bg-white hover:bg-blue-50/40 p-4 flex items-center gap-4 text-left transition-colors cursor-pointer"
          >
            {loadedImgPreview ? (
              <img
                src={loadedImgPreview}
                alt="Uploaded artwork preview"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-contain bg-white border border-slate-200 shrink-0 p-1"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-slate-900">{t.uploadLabel}</p>
                {isVectorizing && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Tracing HD</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{t.uploadHint}</p>
            </div>
          </button>

          {!selectedSpecimenId && loadedImgPreview && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-800 mr-1">
                  Photo Tune:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAutoTune(true);
                    if (loadedImage) {
                      applyVectorOptions(
                        autoTuneImageElement(loadedImage, imagePrep, loadedCropBox)
                      );
                    }
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    autoTune
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Auto Best
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoTune(false);
                    setVecMode('line-art');
                    setThreshold(172);
                    setDetail(5);
                    setMaxStrokes(4400);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    !autoTune && vecMode === 'line-art'
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Sharp Ink
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoTune(false);
                    setVecMode('sketch-hatch');
                    setThreshold(172);
                    setDetail(5);
                    setMaxStrokes(4400);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    !autoTune && vecMode === 'sketch-hatch'
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Pencil Shade
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoTune(false);
                    setVecMode('photo-xdog');
                    setThreshold(156);
                    setDetail(4);
                    setMaxStrokes(3600);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    !autoTune && vecMode === 'photo-xdog'
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Clean Photo
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const nextZoom =
                      imagePrep.cropZoom < 1.2
                        ? 1.35
                        : imagePrep.cropZoom < 1.55
                          ? 1.65
                          : 1;
                    handleChangeImagePrep({
                      ...imagePrep,
                      enabled: nextZoom > 1 || imagePrep.removeBg || imagePrep.contrastBoost,
                      cropZoom: nextZoom,
                    });
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    imagePrep.enabled && imagePrep.cropZoom > 1.05
                      ? 'border-[#2563EB] bg-blue-100 text-[#2563EB]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {imagePrep.enabled && imagePrep.cropZoom > 1.05
                    ? `Zoom ${imagePrep.cropZoom.toFixed(2)}x`
                    : 'Zoom Face'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleChangeImagePrep({
                      ...imagePrep,
                      enabled: true,
                      removeBg: !imagePrep.removeBg,
                    })
                  }
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    imagePrep.enabled && imagePrep.removeBg
                      ? 'border-emerald-600 bg-emerald-100 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Clean BG
                </button>
              </div>
            </div>
          )}

          {/* Studio High-Detail Specimen Gallery */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">{t.specimensHeading}</span>
              <button
                type="button"
                onClick={() => setActiveTab('presets')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Browse {SPECIMEN_ARTWORKS.length} Realistic Artworks &rarr;
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {masterworkSpecimens.map((item) => {
                const selected = selectedSpecimenId === item.id;
                const imgFailed = failedImages[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => loadSpecimen(item)}
                    className={`group rounded-xl border bg-white p-2.5 flex flex-col gap-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="w-full aspect-square rounded-lg bg-slate-50 overflow-hidden flex items-center justify-center">
                      {!imgFailed ? (
                        <CroppedArtworkThumb
                          src={item.src}
                          alt={item.title}
                          cropBox={item.cropBox}
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                          }
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <ImageIcon className="w-6 h-6" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vectorization Parameters */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Vector Tracing Settings
              </span>
              <button
                type="button"
                onClick={handleEnableAutoTune}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  autoTune
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{autoTune ? 'Auto Adjust: ON' : 'Run Auto Adjust'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100">
              {(
                [
                  { id: 'line-art', label: t.modeOutline },
                  { id: 'sketch-hatch', label: t.modeHatch },
                  { id: 'photo-xdog', label: t.modeFill },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setAutoTune(false);
                    setVecMode(m.id);
                  }}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    vecMode === m.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between text-slate-700 font-medium">
                  <span>{t.threshold}</span>
                  <span className="font-mono-tabular text-slate-500">{threshold}</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={235}
                  value={threshold}
                  onChange={(e) => {
                    setAutoTune(false);
                    setThreshold(Number(e.target.value));
                  }}
                  className="accent-[#2563EB] cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between text-slate-700 font-medium">
                  <span>{t.detail}</span>
                  <span className="font-mono-tabular text-slate-500">{detail}/5</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={detail}
                  onChange={(e) => {
                    setAutoTune(false);
                    setDetail(Number(e.target.value));
                  }}
                  className="accent-[#2563EB] cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between text-slate-700 font-medium">
                  <span>{t.maxStrokes}</span>
                  <span className="font-mono-tabular text-slate-500">{maxStrokes}</span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={5000}
                  step={100}
                  value={maxStrokes}
                  onChange={(e) => {
                    setAutoTune(false);
                    setMaxStrokes(Number(e.target.value));
                  }}
                  className="accent-[#2563EB] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                <span>{t.invert}</span>
                <input
                  type="checkbox"
                  checked={invert}
                  onChange={(e) => {
                    setAutoTune(false);
                    setInvert(e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#2563EB]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'presets' && (
        <div className="flex flex-col gap-4">
          {/* Search + Count Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
                placeholder="Search wildlife, portraits, botanical, castles, dragon..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="flex items-center gap-2 whitespace-nowrap">
              {isVectorizing && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Tracing HD</span>
                </span>
              )}
              <span className="text-xs font-semibold text-slate-600">
                {filteredGallery.length} realistic plates
              </span>
            </div>
          </div>

          {/* Category Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {LIBRARY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setLibCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  libCategory === cat
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat === 'Favorites' ? `Favorites (${favoriteIds.length})` : cat}
              </button>
            ))}
          </div>

          {/* Realistic Artwork Grid */}
          {filteredGallery.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              No artworks match your filter. Try selecting All or clearing your search.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredGallery.map((item) => {
                const isFav = favoriteIds.includes(item.id);
                const selected = selectedSpecimenId === item.id;
                const imgFailed = failedImages[item.id];
                return (
                  <div
                    key={item.id}
                    className={`relative group rounded-xl border bg-white p-2.5 flex flex-col gap-2 transition-colors ${
                      selected
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]'
                        : 'border-slate-200 hover:border-[#2563EB]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setFavoriteIds(toggleFavoriteId(item.id))}
                      aria-label={`Favorite ${item.title}`}
                      className="absolute top-3.5 right-3.5 z-10 p-1 rounded-md bg-white/90 border border-slate-200 text-slate-400 hover:text-amber-500 cursor-pointer"
                    >
                      <Star
                        className={`w-3 h-3 ${isFav ? 'fill-amber-400 text-amber-500' : ''}`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => loadSpecimen(item)}
                      className="flex flex-col gap-2 text-left cursor-pointer"
                    >
                      <div className="w-full aspect-square rounded-lg bg-slate-50 overflow-hidden flex items-center justify-center">
                        {!imgFailed ? (
                          <CroppedArtworkThumb
                            src={item.src}
                            alt={item.title}
                            cropBox={item.cropBox}
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                            }
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-slate-400">
                            <ImageIcon className="w-6 h-6" />
                          </div>
                        )}
                      </div>
                      <div className="w-full min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.category} · {item.cropBox ? 'Close-Up Study' : 'Full Plate'}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'text' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-4">
          <textarea
            rows={2}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={t.textPlaceholder}
            className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base font-semibold text-slate-900 focus:outline-none focus:border-[#2563EB]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100">
              {(['sans', 'serif', 'mono'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTextFont(f)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                    textFont === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={textBold}
                  onChange={(e) => setTextBold(e.target.checked)}
                  className="accent-[#2563EB]"
                />
                <span>{t.textBold}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={textFilled}
                  onChange={(e) => setTextFilled(e.target.checked)}
                  className="accent-[#2563EB]"
                />
                <span>{t.textFilled}</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'freehand' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-600">{t.freehandHint}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = freehandStrokes.slice(0, -1);
                  setFreehandStrokes(next);
                  onUpdateStrokes(next.filter((s) => s.length >= 2));
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{t.undo}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFreehandStrokes([]);
                  onUpdateStrokes([]);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{t.clear}</span>
              </button>
            </div>
          </div>
          <canvas
            ref={padRef}
            width={480}
            height={300}
            onPointerDown={handlePadDown}
            onPointerMove={handlePadMove}
            onPointerUp={handlePadUp}
            className="w-full h-56 rounded-lg border border-slate-200 bg-white touch-none cursor-crosshair"
          />
        </div>
      )}

      {/* 5 Separate Toggleable Function Modules */}
      <FeatureToolboxPanel
        imagePrep={imagePrep}
        onChangeImagePrep={handleChangeImagePrep}
        multiColorEnabled={multiColorEnabled}
        onToggleMultiColor={onToggleMultiColor}
        activeColorCount={activeColorCount}
        roundTimerSec={roundTimerSec}
        onChangeRoundTimer={onChangeRoundTimer}
        parallelLines={parallelLines}
        onChangeParallelLines={onChangeParallelLines}
        hudScale={hudScale}
        onChangeHudScale={onChangeHudScale}
        hudOpacity={hudOpacity}
        onChangeHudOpacity={onChangeHudOpacity}
        hudCompact={hudCompact}
        onChangeHudCompact={onChangeHudCompact}
        savedArtworks={savedArtworks}
        canSaveCurrent={strokes.length > 0}
        onSaveCurrentArtwork={(name) => {
          setSavedArtworks(saveCustomArtwork(name, strokes, strokeColors));
        }}
        onLoadSavedArtwork={(item) => {
          onUpdateStrokes(item.strokes, item.colors);
        }}
        onDeleteSavedArtwork={(id) => {
          setSavedArtworks(deleteSavedArtwork(id));
        }}
      />

      {/* Clean Unboxed Output Telemetry & Preview Ink Strip */}
      <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          <span>
            <strong className="font-mono-tabular text-slate-900">
              {stats.strokes.length.toLocaleString()}
            </strong>{' '}
            {t.strokesStat.toLowerCase()}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-mono-tabular text-slate-900">
              {stats.totalPoints.toLocaleString()}
            </strong>{' '}
            {t.pointsStat.toLowerCase()}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-mono-tabular text-slate-900">
              {stats.estimatedSeconds}s
            </strong>{' '}
            est.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-600">{t.penColorLabel}</span>
          <div className="flex items-center gap-1.5">
            {INK_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onChangePenColor(hex)}
                aria-label={`Select preview ink ${hex}`}
                style={{ backgroundColor: hex }}
                className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                  penColor === hex ? 'ring-2 ring-offset-2 ring-[#2563EB] scale-110' : ''
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

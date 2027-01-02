import { Camera, Check, Copy, Download, FileCode2, ImagePlus, ScanLine, Shuffle, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type DragEvent,
  type FocusEvent,
  type ReactElement,
} from "react";
import { ColorField } from "./components/ColorField";
import { FieldHead, GroupHead } from "./components/FieldHead";
import { HelpTip } from "./components/HelpTip";
import { Section } from "./components/Section";
import { Segmented } from "./components/Segmented";
import { DotSample, EyeSample } from "./components/ShapeSample";
import { UploadField } from "./components/UploadField";
import { NumberField } from "./components/NumberField";
import { SizeField } from "./components/SizeField";
import { SliderField } from "./components/SliderField";
import { TextualField } from "./components/TextualField";
import {
  type DotShape,
  type ErrorCorrection,
  type QRBackground,
  type QRGradient,
  generateQRCode,
} from "./core/qr";
import { customPathError, viewBoxError } from "./core/qr/validator";
import { downloadBlob, svgBlob, svgToPngBlob } from "./core/export/png";
import { generateFluidQRCode, type FluidEyeStyle } from "./core/qr/fluid";
import { wrapPoster, type PosterField, type PosterTemplate } from "./core/poster";
import { scanAdvice, type FixKind, type Variant } from "./app/advice";
import { COLOR_PRESETS } from "./app/presets";
import classicThumb from "./assets/thumbs/classic.webp";
import fluidThumb from "./assets/thumbs/fluid.webp";
import pixelThumb from "./assets/thumbs/pixel.webp";
import halftoneThumb from "./assets/thumbs/halftone.webp";
import doodleThumb from "./assets/thumbs/doodle.webp";
import iconsThumb from "./assets/thumbs/icons.webp";
import topographyThumb from "./assets/thumbs/topography.webp";
import blocksThumb from "./assets/thumbs/blocks.webp";
import { generateQArt, renderQArtSvg, type PixelDetail, type QArtResult } from "./core/qart";
import { generateHalftone, renderHalftoneSvg, type HalftoneResult } from "./core/halftone";
import { generateTopographyAsync } from "./core/topography/async";
import type { TopographyResult } from "./core/topography";
import { BLOCK_PALETTES, generateBlocks, type BlockLook, type BlockPalette, type BlocksResult } from "./core/blocks";
import { IDENTITY_TRANSFORM, isIdentityTransform, transformSvg, type TransformOptions } from "./core/transform";
import { writable } from "./core/doodle/engine/index.js";
import {
  ART_INKS,
  ART_ROUNDS,
  defaultLetteringWords,
  defaultMessage,
  generateArt,
  hostOf,
  normalizeQRText,
  renderArtSvg,
  type GeneratedArt,
  type LetteringOptions,
  type LetteringWords,
} from "./core/doodle/generate";
import { contrastRatio, contrastWarning } from "./core/scan/contrast";
import { decodeQrFile, decodeQrPixels, describeQrContent } from "./core/qr/input";
import { useAnnouncement } from "./hooks/useAnnouncement";
import { useNumberInput } from "./hooks/useNumberInput";
import { useScanGate } from "./hooks/useScanGate";

type PaintMode = "solid" | "linear" | "radial";

const VARIANTS: Array<{ value: Variant; label: string; detail: string; thumb: string }> = [
  { value: "classic", label: "Classic", detail: "Dot shapes, gradients and a centre logo.", thumb: classicThumb },
  { value: "fluid", label: "Fluid", detail: "Connected modules with rounded joins.", thumb: fluidThumb },
  { value: "pixel", label: "Pixel Art", detail: "Your image solved into the modules. Needs an image.", thumb: pixelThumb },
  { value: "halftone", label: "Halftone", detail: "Your photo as texture. Needs an image.", thumb: halftoneThumb },
  { value: "doodle", label: "Doodle", detail: "Hand-drawn marker page or lettering.", thumb: doodleThumb },
  { value: "icons", label: "Icons", detail: "A grid of flat-colour icons.", thumb: iconsThumb },
  { value: "blocks", label: "Blocks", detail: "Colour-coded codeword blocks and error correction.", thumb: blocksThumb },
  { value: "topography", label: "Topo", detail: "Contour map sheet solved around your link.", thumb: topographyThumb },
];

const DOODLE_MECHANISMS: Array<{ value: "marker" | "lettering"; label: string }> = [
  { value: "marker", label: "Marker page" },
  { value: "lettering", label: "Lettering" },
];

const ERROR_LEVELS: Array<{ value: ErrorCorrection; label: string; detail: string }> = [
  { value: "L", label: "L", detail: "7%" },
  { value: "M", label: "M", detail: "15%" },
  { value: "Q", label: "Q", detail: "25%" },
  { value: "H", label: "H", detail: "30%" },
];

const DOT_SHAPES: Array<{ value: DotShape; label: string; graphic: ReactElement }> = [
  ...(["square", "rounded", "circle", "diamond"] as const).map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
    graphic: <DotSample shape={value} />,
  })),
  {
    value: "custom",
    label: "Custom",
    graphic: (
      <svg className="sample" viewBox="0 0 3 3" aria-hidden="true">
        <path d="M.5 .2 1.5 .9 2.5 .2 2.1 1.5 2.5 2.8 1.5 2.1 .5 2.8 .9 1.5Z" />
      </svg>
    ),
  },
];

const EYE_SHAPES = (["square", "rounded", "circle", "diamond"] as const).map((value) => ({
  value: value as DotShape,
  label: value[0].toUpperCase() + value.slice(1),
  graphic: <EyeSample shape={value} />,
}));

const EYE_STYLES: Array<{ value: FluidEyeStyle; label: string; graphic: ReactElement }> = (
  ["rounded", "circle", "square"] as const
).map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1), graphic: <EyeSample shape={value} /> }));

type Frame = PosterTemplate | "none";

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const frameIcon = (width: number, height: number, code: [number, number, number], lines: number[][], disc = false) => (
  <svg className="frame-sample" viewBox="0 0 40 36" aria-hidden="true">
    <rect className="page" x={(40 - width) / 2} y={(36 - height) / 2} width={width} height={height} />
    {disc ? <circle className="disc" cx="20" cy={code[1] + code[2] / 2} r={code[2] * 0.75} /> : null}
    <rect x={code[0]} y={code[1]} width={code[2]} height={code[2]} />
    {lines.map(([x, y, length]) => (
      <rect key={y} x={x} y={y} width={length} height="2" />
    ))}
  </svg>
);

const FRAMES: Array<{ value: Frame; label: string; graphic: ReactElement }> = [
  { value: "none", label: "None", graphic: frameIcon(30, 30, [10, 8, 20], []) },
  { value: "stack", label: "Portrait", graphic: frameIcon(24, 34, [13, 8, 14], [[13, 4, 14], [11, 27, 18]]) },
  { value: "wide", label: "Landscape", graphic: frameIcon(38, 24, [4, 11, 14], [[22, 13, 14], [22, 18, 10]]) },
  { value: "circle", label: "Badge", graphic: frameIcon(26, 34, [15, 6, 10], [[13, 24, 14], [15, 28, 10]], true) },
];

const POSTER_FIELD_NAMES: Record<PosterField, string> = { title: "headline", subtitle: "subtitle", footer: "call to action" };

const PIXEL_DETAILS: Array<{ value: PixelDetail; label: string; detail: string }> = [
  { value: "low", label: "Low", detail: "37×37" },
  { value: "medium", label: "Medium", detail: "53×53" },
  { value: "high", label: "High", detail: "69×69" },
];

const PAINT_MODES: Array<{ value: PaintMode; label: string }> = [
  { value: "solid", label: "Solid" },
  { value: "linear", label: "Linear" },
  { value: "radial", label: "Radial" },
];

const SIZE_PRESETS = [512, 1024, 2048].map((value) => ({ value, label: String(value) }));

const CHANGED_NOTE = "The design changed";
const DRAWING_STOPPED = "Drawing stopped. Press Shuffle to try again.";

const CUSTOM_PRESET = {
  path: "M0.5 0 L1 0.5 L0.5 1 L0 0.5 Z",
  viewBox: "0 0 1 1",
};

const MAX_LOGO_BYTES = 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

interface OutputView {
  /** False while the artwork on screen was made from older inputs than the ones in the form. */
  current: boolean;
  svg: string;
  scanSvg: string;
  scanModules: number;
  displayModules: number;
  text: string;
  width: number;
  height: number;
}

/** Data URLs must decode as images before they replace the current asset. */
async function readImage(file: File): Promise<string> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = url;
  await image.decode();
  return url;
}

interface Asset {
  src: string;
  name: string;
  error: string | null;
  reading: boolean;
}

const NO_ASSET: Asset = { src: "", name: "", error: null, reading: false };

function useImageAsset(maxBytes: number, onAccept?: () => void) {
  const [asset, setAsset] = useState<Asset>(NO_ASSET);
  const job = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    const mine = ++job.current;
    const fail = (error: string) => setAsset((previous) => ({ ...previous, error, reading: false }));
    if (!file.type.startsWith("image/")) {
      fail("That file is not an image. Choose another.");
      return;
    }
    if (file.size > maxBytes) {
      fail(`That file is over ${maxBytes / 1024 / 1024} MB. Choose a smaller one.`);
      return;
    }
    setAsset((previous) => ({ ...previous, error: null, reading: true }));
    try {
      const src = await readImage(file);
      if (job.current === mine) {
        setAsset({ src, name: file.name, error: null, reading: false });
        onAccept?.();
      }
    } catch {
      if (job.current === mine) {
        fail("That image could not be read. Choose another.");
      }
    }
  };

  const remove = () => {
    job.current += 1;
    setAsset(NO_ASSET);
    inputRef.current?.focus();
  };

  return { ...asset, inputRef, load, remove };
}

function friendlyError(message: string): string {
  if (/data must be a non-empty string/i.test(message)) {
    return "Enter a link or some text to generate a QR code.";
  }
  if (/export\.size must be an integer/i.test(message)) {
    return "Size must be a whole number between 128 and 4096.";
  }
  if (/dot\.custom\.path must contain SVG path data only/i.test(message)) {
    return "Custom path can only contain SVG path commands and numbers.";
  }
  if (/dot\.custom\.path must not be empty/i.test(message)) {
    return "Enter a custom SVG path.";
  }
  if (/dot\.custom\.viewBox/i.test(message)) {
    return "ViewBox needs four numbers, for example 0 0 1 1.";
  }
  if (/export\.margin must be an integer/i.test(message)) {
    return "Margin must be a whole number from 0 to 16.";
  }
  if (/dot\.gradient/i.test(message)) {
    return "Check the gradient colours and angle.";
  }
  if (/logo\.src/i.test(message)) {
    return "That logo file could not be used. Try PNG, JPG, WebP or SVG.";
  }
  if (/logo\.(sizeRatio|paddingRatio|backgroundColor)/i.test(message)) {
    return "Logo size, clear space or plate colour is out of range.";
  }
  if (/background/i.test(message)) {
    return "Choose a valid background colour.";
  }
  return message;
}

export function App() {
  const [data, setData] = useState("https://glassgallery.my.id");
  const [variant, setVariant] = useState<Variant>("classic");
  const [errorCorrection, setErrorCorrection] = useState<ErrorCorrection>("H");
  const [shape, setShape] = useState<DotShape>("rounded");
  const [finderShape, setFinderShape] = useState<DotShape>("square");
  const [foreground, setForeground] = useState("#111827");
  const [finderColor, setFinderColor] = useState("#111827");
  const [backgroundMode, setBackgroundMode] = useState<QRBackground["type"]>("colored");
  const [backgroundColor, setBackgroundColor] = useState("#F8FAFC");
  const [size, setSize] = useState(1024);
  const marginField = useNumberInput(4, 0, 16, "Margin must be a whole number from 0 to 16.");
  const margin = marginField.value;
  const [customPathInput, setCustomPathInput] = useState(CUSTOM_PRESET.path);
  const [customPath, setCustomPath] = useState(CUSTOM_PRESET.path);
  const [customViewBoxInput, setCustomViewBoxInput] = useState(CUSTOM_PRESET.viewBox);
  const [customViewBox, setCustomViewBox] = useState(CUSTOM_PRESET.viewBox);
  const [paintMode, setPaintMode] = useState<PaintMode>("solid");
  const [gradientEnd, setGradientEnd] = useState("#104f91");
  const angleField = useNumberInput(45, 0, 360, "Angle must be a whole number from 0 to 360.");
  const gradientAngle = angleField.value;
  const [colorResetSignal, setColorResetSignal] = useState(0);
  const [fluidEyeStyle, setFluidEyeStyle] = useState<FluidEyeStyle>("rounded");
  const [fluidRadius, setFluidRadius] = useState(36);
  const [posterEnabled, setPosterEnabled] = useState(false);
  const [posterTemplate, setPosterTemplate] = useState<PosterTemplate>("stack");
  const [posterTitle, setPosterTitle] = useState("Scan me");
  const [posterSubtitle, setPosterSubtitle] = useState("");
  const [posterFooter, setPosterFooter] = useState("Point your camera");
  const [posterBackground, setPosterBackground] = useState("#f6f3ec");
  const [posterAccent, setPosterAccent] = useState("#1c1a17");
  const [logoSizeRatio, setLogoSizeRatio] = useState(20);
  const [logoPaddingRatio, setLogoPaddingRatio] = useState(28);
  const [logoBackgroundColor, setLogoBackgroundColor] = useState("#FFFFFF");
  const [logoShowPlate, setLogoShowPlate] = useState(true);
  const [message, setMessage] = useState("");
  const [doodleMechanism, setDoodleMechanism] = useState<"marker" | "lettering">("marker");
  const [lettering, setLettering] = useState<LetteringWords>({ top: "", mid: "", bot: "" });
  const [letteringUnderline, setLetteringUnderline] = useState(true);
  const [letteringDoodles, setLetteringDoodles] = useState(true);
  const [ink, setInk] = useState<string>(ART_INKS[0].value);
  const [iconFill, setIconFill] = useState("#ffd65c");
  const [shuffleNonce, setShuffleNonce] = useState(0);
  const [pixelDetail, setPixelDetail] = useState<PixelDetail>("medium");
  const [halftoneStrength, setHalftoneStrength] = useState(80);
  const [imageContrast, setImageContrast] = useState(50);
  const [imageInvert, setImageInvert] = useState(false);
  const [sizeInput, setSizeInput] = useState("1024");
  const [sizeError, setSizeError] = useState<string | null>(null);
  const [eyesMatchForeground, setEyesMatchForeground] = useState(true);
  const [artAttempt, setArtAttempt] = useState(0);
  const [exportNote, setExportNote] = useState<string | null>(null);

  // Each result remembers the inputs that produced it; only a match with the live inputs may be downloaded.
  const [classicOutput, setClassicOutput] = useState<{ svg: string; modules: number; text: string; source: object } | null>(
    null,
  );
  const [fluidOutput, setFluidOutput] = useState<{ svg: string; modules: number; text: string; source: object } | null>(
    null,
  );
  const [pixelArt, setPixelArt] = useState<(QArtResult & { key: string }) | null>(null);
  const [halftoneArt, setHalftoneArt] = useState<(HalftoneResult & { key: string }) | null>(null);
  const [artResult, setArtResult] = useState<(GeneratedArt & { key: string }) | null>(null);
  const [artGenerating, setArtGenerating] = useState(false);
  const [topographyResult, setTopographyResult] = useState<(TopographyResult & { key: string }) | null>(null);
  const [topographyBusy, setTopographyBusy] = useState(false);
  const [qrImporting, setQrImporting] = useState(false);
  const [qrImportError, setQrImportError] = useState<string | null>(null);
  const [qrImportNote, setQrImportNote] = useState<string | null>(null);
  const [contentOver, setContentOver] = useState(false);
  const [cameraAvailable, setCameraAvailable] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [blockPalette, setBlockPalette] = useState<BlockPalette>("signal");
  const [blockLook, setBlockLook] = useState<BlockLook>("weave");
  const [blocksResult, setBlocksResult] = useState<(BlocksResult & { key: string }) | null>(null);
  const [rotation, setRotation] = useState(0);
  const [skewX, setSkewX] = useState(0);
  const [skewY, setSkewY] = useState(0);
  const [scalePercent, setScalePercent] = useState(100);
  const [imageBusy, setImageBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logoAsset = useImageAsset(MAX_LOGO_BYTES, () => setErrorCorrection("H"));
  const imageAsset = useImageAsset(MAX_IMAGE_BYTES);
  const { src: logoSrc } = logoAsset;
  const { src: imageSrc } = imageAsset;
  const imageInputRef = imageAsset.inputRef;
  const [invalidHex, setInvalidHex] = useState<ReadonlySet<string>>(new Set());
  const reportHex = useCallback((id: string, invalid: boolean) => {
    setInvalidHex((previous) => {
      if (previous.has(id) === invalid) {
        return previous;
      }
      const next = new Set(previous);
      if (invalid) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ image: true, style: true });
  const toggleSection = useCallback((id: string, open: boolean) => {
    setOpenSections((previous) => (Boolean(previous[id]) === open ? previous : { ...previous, [id]: open }));
  }, []);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dockVisible, setDockVisible] = useState(false);
  const matRef = useRef<HTMLDivElement>(null);
  const qrImportJobRef = useRef(0);
  const cameraRequestRef = useRef(0);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingDockFocusRef = useRef<"svg" | "png" | null>(null);
  const previewSvgRef = useRef<HTMLButtonElement>(null);
  const previewPngRef = useRef<HTMLButtonElement>(null);
  const imageJobRef = useRef(0);
  const artControllerRef = useRef<AbortController | null>(null);
  const artCacheRef = useRef<
    Partial<Record<"doodle" | "icons", { key: string; result: GeneratedArt }>>
  >({});
  const shuffleRef = useRef<HTMLButtonElement>(null);
  const previewHeadingRef = useRef<HTMLHeadingElement>(null);

  // A focused control that unmounts would drop focus to <body>; these hand it to the nearest sensible control.
  const handOffFocus = (node: HTMLElement | null, target: () => HTMLElement | null) => () => {
    if (node && document.activeElement === node) {
      target()?.focus();
    }
  };
  const cancelButtonRef = useCallback(
    (node: HTMLButtonElement | null) => handOffFocus(node, () => shuffleRef.current),
    [],
  );
  const chooseImageRef = useCallback(
    (node: HTMLButtonElement | null) => handOffFocus(node, () => imageInputRef.current),
    [],
  );
  const resetButtonRef = useCallback(
    (node: HTMLButtonElement | null) => handOffFocus(node, () => previewHeadingRef.current),
    [],
  );

  const [debouncedData, setDebouncedData] = useState(data);
  const [debouncedMessage, setDebouncedMessage] = useState(message);
  const [debouncedLettering, setDebouncedLettering] = useState(lettering);
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedData(data);
      setDebouncedMessage(message);
      setDebouncedLettering(lettering);
    }, 300);
    return () => clearTimeout(handler);
  }, [data, message, lettering]);

  const imageBackground = backgroundColor;
  const normalizedData = normalizeQRText(debouncedData);
  const suggestedLettering = useMemo(() => defaultLetteringWords(normalizedData), [normalizedData]);
  const letteringOptions = useMemo<LetteringOptions>(
    () => ({
      top: debouncedLettering.top.trim() || suggestedLettering.top,
      mid: debouncedLettering.mid.trim() || suggestedLettering.mid,
      bot: debouncedLettering.bot.trim() || suggestedLettering.bot,
      underline: letteringUnderline,
      doodles: letteringDoodles,
    }),
    [debouncedLettering, letteringUnderline, letteringDoodles, suggestedLettering],
  );
  const letteringKey = `${letteringOptions.top}\u0001${letteringOptions.mid}\u0001${letteringOptions.bot}\u0001${letteringOptions.underline}\u0001${letteringOptions.doodles}`;
  const effectiveFinderColor = eyesMatchForeground ? foreground : finderColor;

  const customPathProblem = customPathError(customPathInput);
  const viewBoxProblem = viewBoxError(customViewBoxInput);
  const pathFieldError = customPathProblem ? friendlyError(customPathProblem) : null;
  const viewBoxFieldError = viewBoxProblem ? friendlyError(viewBoxProblem) : null;
  const updateCustomPath = (raw: string) => {
    setCustomPathInput(raw);
    if (!customPathError(raw)) {
      setCustomPath(raw);
    }
  };
  const updateViewBox = (raw: string) => {
    setCustomViewBoxInput(raw);
    if (!viewBoxError(raw)) {
      setCustomViewBox(raw);
    }
  };

  const updateSize = (raw: string) => {
    setSizeInput(raw);
    const trimmed = raw.trim();
    const parsed = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || !Number.isInteger(parsed) || parsed < 128 || parsed > 4096) {
      setSizeError("Size must be a whole number between 128 and 4096.");
      return;
    }
    setSizeError(null);
    setSize(parsed);
  };

  const gradient = useMemo<QRGradient | undefined>(() => {
    if (paintMode === "solid") {
      return undefined;
    }
    return {
      type: paintMode,
      from: foreground,
      to: gradientEnd,
      ...(paintMode === "linear" ? { angle: gradientAngle } : {}),
    };
  }, [paintMode, foreground, gradientEnd, gradientAngle]);

  const background = useMemo<QRBackground>(
    () =>
      backgroundMode === "none"
        ? { type: "none" }
        : { type: "colored", color: backgroundColor },
    [backgroundMode, backgroundColor],
  );

  const qrConfig = useMemo(
    () => ({
      data: normalizedData,
      errorCorrection,
      dot: {
        shape,
        finderShape,
        color: foreground,
        finderColor: effectiveFinderColor,
        eyesMatchForeground,
        custom:
          shape === "custom"
            ? {
                path: customPath,
                viewBox: customViewBox,
              }
            : undefined,
        gradient,
      },
      export: {
        background,
        size,
        margin,
      },
      logo: logoSrc
        ? {
            src: logoSrc,
            sizeRatio: logoSizeRatio / 100,
            paddingRatio: logoPaddingRatio / 100,
            backgroundColor: logoBackgroundColor,
            showPlate: logoShowPlate,
          }
        : undefined,
    }),
    [
      backgroundColor,
      backgroundMode,
      background,
      customPath,
      customViewBox,
      errorCorrection,
      effectiveFinderColor,
      eyesMatchForeground,
      finderShape,
      foreground,
      gradient,
      logoBackgroundColor,
      logoPaddingRatio,
      logoShowPlate,
      logoSizeRatio,
      logoSrc,
      margin,
      normalizedData,
      shape,
      size,
    ],
  );

  const fluidConfig = useMemo(
    () => ({
      data: normalizedData,
      errorCorrection,
      dot: {
        shape: "square" as const,
        color: foreground,
        finderColor: effectiveFinderColor,
        gradient,
        eyesMatchForeground,
      },
      export: {
        background,
        size,
        margin,
      },
      eyeStyle: fluidEyeStyle,
      cornerRadius: fluidRadius / 100,
    }),
    [
      background,
      effectiveFinderColor,
      errorCorrection,
      eyesMatchForeground,
      fluidEyeStyle,
      fluidRadius,
      foreground,
      gradient,
      margin,
      normalizedData,
      size,
    ],
  );

  useEffect(() => {
    if (variant !== "classic") {
      return;
    }
    let cancelled = false;
    setError(null);
    generateQRCode(qrConfig)
      .then((result) => {
        if (cancelled) {
          return;
        }
        setClassicOutput({ svg: result.svg, modules: result.modules, text: qrConfig.data, source: qrConfig });
      })
      .catch((unknownError: unknown) => {
        if (cancelled) {
          return;
        }
        setClassicOutput(null);
        setError(unknownError instanceof Error ? friendlyError(unknownError.message) : "Unable to generate QR code");
      });
    return () => {
      cancelled = true;
    };
  }, [variant, qrConfig]);

  useEffect(() => {
    if (variant !== "fluid") {
      return;
    }
    let cancelled = false;
    setError(null);
    generateFluidQRCode(fluidConfig)
      .then((result) => {
        if (cancelled) {
          return;
        }
        setFluidOutput({ svg: result.svg, modules: result.modules, text: fluidConfig.data, source: fluidConfig });
      })
      .catch((unknownError: unknown) => {
        if (cancelled) {
          return;
        }
        setFluidOutput(null);
        setError(unknownError instanceof Error ? friendlyError(unknownError.message) : "Unable to generate Fluid QR code");
      });
    return () => {
      cancelled = true;
    };
  }, [variant, fluidConfig]);

  const pixelKey = useMemo(
    () => JSON.stringify([normalizedData, imageSrc.length, imageAsset.name, pixelDetail, imageContrast, imageInvert]),
    [normalizedData, imageSrc, imageAsset.name, pixelDetail, imageContrast, imageInvert],
  );
  const halftoneKey = useMemo(
    () => JSON.stringify([normalizedData, imageSrc.length, imageAsset.name, halftoneStrength, imageContrast, imageInvert]),
    [normalizedData, imageSrc, imageAsset.name, halftoneStrength, imageContrast, imageInvert],
  );
  // The image itself is part of the identity, so a same-named, same-sized replacement must not match.
  const pixelSource = useRef("");
  const halftoneSource = useRef("");

  useEffect(() => {
    if (variant !== "pixel") {
      return;
    }
    const job = ++imageJobRef.current;
    let cancelled = false;
    if (!imageSrc) {
      setPixelArt(null);
      setImageBusy(false);
      setError(null);
      return;
    }
    if (!normalizedData) {
      setPixelArt(null);
      setImageBusy(false);
      setError("Enter a link or some text to generate a QR code.");
      return;
    }
    setImageBusy(true);
    setError(null);
    const run = async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (cancelled || imageJobRef.current !== job) {
        return;
      }
      try {
        const result = await generateQArt({
          data: normalizedData,
          imageSrc,
          detail: pixelDetail,
          contrast: imageContrast,
          invert: imageInvert,
        });
        if (cancelled || imageJobRef.current !== job) {
          return;
        }
        pixelSource.current = imageSrc;
        setPixelArt({ ...result, key: pixelKey });
        setError(null);
      } catch (unknownError: unknown) {
        if (cancelled || imageJobRef.current !== job) {
          return;
        }
        setPixelArt(null);
        setError(unknownError instanceof Error ? friendlyError(unknownError.message) : "Unable to build Pixel Art");
      } finally {
        if (!cancelled && imageJobRef.current === job) {
          setImageBusy(false);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [variant, normalizedData, imageSrc, pixelDetail, imageContrast, imageInvert, pixelKey]);

  useEffect(() => {
    if (variant !== "halftone") {
      return;
    }
    const job = ++imageJobRef.current;
    let cancelled = false;
    if (!imageSrc) {
      setHalftoneArt(null);
      setImageBusy(false);
      setError(null);
      return;
    }
    if (!normalizedData) {
      setHalftoneArt(null);
      setImageBusy(false);
      setError("Enter a link or some text to generate a QR code.");
      return;
    }
    setImageBusy(true);
    setError(null);
    const run = async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (cancelled || imageJobRef.current !== job) {
        return;
      }
      try {
        const result = await generateHalftone({
          data: normalizedData,
          imageSrc,
          strength: halftoneStrength,
          contrast: imageContrast,
          invert: imageInvert,
          errorCorrection: "H",
        });
        if (cancelled || imageJobRef.current !== job) {
          return;
        }
        halftoneSource.current = imageSrc;
        setHalftoneArt({ ...result, key: halftoneKey });
        setError(null);
      } catch (unknownError: unknown) {
        if (cancelled || imageJobRef.current !== job) {
          return;
        }
        setHalftoneArt(null);
        setError(
          unknownError instanceof Error ? friendlyError(unknownError.message) : "Unable to build Photo Halftone",
        );
      } finally {
        if (!cancelled && imageJobRef.current === job) {
          setImageBusy(false);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [variant, normalizedData, imageSrc, halftoneStrength, imageContrast, imageInvert, halftoneKey]);

  const usesLettering = variant === "doodle" && doodleMechanism === "lettering";
  const artKey = `${variant}\u0000${normalizedData}\u0000${usesLettering ? "" : debouncedMessage}\u0000${shuffleNonce}\u0000${usesLettering ? letteringKey : ""}`;

  useEffect(() => {
    if (variant !== "doodle" && variant !== "icons") {
      return;
    }
    if (!normalizedData) {
      setArtResult(null);
      setArtGenerating(false);
      setArtAttempt(0);
      setError("Enter a link or some text to generate a QR code.");
      return;
    }
    const key = artKey;
    const cached = artCacheRef.current[variant];
    if (cached && cached.key === key) {
      setArtResult({ ...cached.result, key });
      setArtGenerating(false);
      setArtAttempt(0);
      setError(null);
      return;
    }
    let disposed = false;
    const controller = new AbortController();
    artControllerRef.current = controller;
    setArtGenerating(true);
    setArtAttempt(0);
    setError(null);
    generateArt({
      text: normalizedData,
      message: debouncedMessage,
      look: variant,
      mechanism: variant === "doodle" ? doodleMechanism : "marker",
      lettering: usesLettering ? letteringOptions : undefined,
      signal: controller.signal,
      onProgress: (progress) => {
        if (!controller.signal.aborted) {
          setArtAttempt(progress.round);
        }
      },
    })
      .then((result) => {
        if (disposed || controller.signal.aborted) {
          return;
        }
        artCacheRef.current[variant] = { key, result };
        setArtResult({ ...result, key });
        setArtGenerating(false);
        setArtAttempt(0);
        setError(null);
      })
      .catch((unknownError: unknown) => {
        if (disposed) {
          return;
        }
        if (controller.signal.aborted) {
          setArtGenerating(false);
          setArtAttempt(0);
          setError(DRAWING_STOPPED);
          return;
        }
        setArtResult(null);
        setArtGenerating(false);
        setArtAttempt(0);
        setError(
          unknownError instanceof Error ? friendlyError(unknownError.message) : "Unable to draw a QR code",
        );
      });
    return () => {
      disposed = true;
      controller.abort();
      if (artControllerRef.current === controller) {
        artControllerRef.current = null;
      }
    };
  }, [variant, normalizedData, debouncedMessage, shuffleNonce, doodleMechanism, usesLettering, letteringKey, letteringOptions, artKey]);

  useEffect(() => {
    if (variant !== "topography") {
      return;
    }
    if (!normalizedData) {
      setTopographyResult(null);
      setTopographyBusy(false);
      setError("Enter a link or some text to generate a QR code.");
      return;
    }
    const key = JSON.stringify([normalizedData, foreground, backgroundColor, shuffleNonce]);
    let cancelled = false;
    const controller = new AbortController();
    setTopographyBusy(true);
    setError(null);
    generateTopographyAsync(
      {
        data: normalizedData,
        seed: shuffleNonce + 1,
        ink: foreground,
        paper: backgroundColor,
        size: 1024,
      },
      controller.signal,
    )
      .then((result) => {
        if (!cancelled) {
          setTopographyResult({ ...result, key });
          setTopographyBusy(false);
          setError(null);
        }
      })
      .catch((unknownError: unknown) => {
        if (cancelled || (unknownError instanceof Error && unknownError.name === "AbortError")) {
          return;
        }
        setTopographyResult(null);
        setTopographyBusy(false);
        setError(unknownError instanceof Error ? friendlyError(unknownError.message) : "Unable to build Topography");
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [variant, normalizedData, foreground, backgroundColor, shuffleNonce]);

  const blocksKey = JSON.stringify([
    normalizedData,
    errorCorrection,
    foreground,
    backgroundColor,
    blockPalette,
    blockLook,
    margin,
    size,
  ]);
  useEffect(() => {
    if (variant !== "blocks") {
      return;
    }
    if (!normalizedData) {
      setBlocksResult(null);
      setError("Enter a link or some text to generate a QR code.");
      return;
    }
    try {
      const result = generateBlocks({
        data: normalizedData,
        errorCorrection,
        ink: foreground,
        paper: backgroundColor,
        palette: blockPalette,
        look: blockLook,
        size,
        margin,
      });
      setBlocksResult({ ...result, key: blocksKey });
      setError(null);
    } catch (unknownError: unknown) {
      setBlocksResult(null);
      setError(unknownError instanceof Error ? friendlyError(unknownError.message) : "Unable to build Blocks");
    }
  }, [variant, normalizedData, errorCorrection, foreground, backgroundColor, blockPalette, blockLook, margin, size, blocksKey]);

  const transformOptions = useMemo<TransformOptions>(
    () => ({
      rotate: rotation,
      skewX,
      skewY,
      scale: scalePercent / 100,
    }),
    [rotation, skewX, skewY, scalePercent],
  );
  const transformActive = !isIdentityTransform(transformOptions);

  const artSvg = useMemo(
    () =>
      artResult
        ? renderArtSvg(artResult.art, ink, size, artResult.look === "icons" ? iconFill : undefined)
        : "",
    [artResult, iconFill, ink, size],
  );
  const pixelSvg = useMemo(
    () => (pixelArt ? renderQArtSvg(pixelArt.matrix, foreground, imageBackground, size) : ""),
    [pixelArt, foreground, imageBackground, size],
  );
  const halftoneSvg = useMemo(
    () => (halftoneArt ? renderHalftoneSvg(halftoneArt.subcells, foreground, imageBackground, size) : ""),
    [halftoneArt, foreground, imageBackground, size],
  );
  const topographyHeight = topographyResult ? Math.max(1, Math.round(size * topographyResult.aspect)) : size;
  const topographySvg = useMemo(
    () =>
      topographyResult
        ? topographyResult.svg.replace(
            /width="\d+" height="\d+"/,
            `width="${size}" height="${Math.max(1, Math.round(size * topographyResult.aspect))}"`,
          )
        : "",
    [topographyResult, size],
  );

  const letteringSynced =
    variant !== "doodle" || doodleMechanism !== "lettering" || JSON.stringify(lettering) === JSON.stringify(debouncedLettering);
  const contentSynced = debouncedData === data && debouncedMessage === message && letteringSynced;
  const square = { width: size, height: size };

  const baseOutput: OutputView | null = (() => {
    switch (variant) {
      case "classic":
      case "fluid": {
        const result = variant === "classic" ? classicOutput : fluidOutput;
        return result
          ? {
              ...square,
              current: result.source === (variant === "classic" ? qrConfig : fluidConfig),
              svg: result.svg,
              scanSvg: result.svg,
              scanModules: result.modules + margin * 2,
              displayModules: result.modules,
              text: result.text,
            }
          : null;
      }
      case "pixel":
        return pixelArt && pixelSvg && pixelArt.text === normalizedData
          ? {
              ...square,
              current: pixelArt.key === pixelKey && pixelSource.current === imageSrc,
              svg: pixelSvg,
              scanSvg: pixelSvg,
              scanModules: pixelArt.matrix.length + 8,
              displayModules: pixelArt.matrix.length,
              text: pixelArt.text,
            }
          : null;
      case "halftone":
        return halftoneArt && halftoneSvg && halftoneArt.text === normalizedData
          ? {
              ...square,
              current: halftoneArt.key === halftoneKey && halftoneSource.current === imageSrc,
              svg: halftoneSvg,
              scanSvg: halftoneSvg,
              scanModules: halftoneArt.totalModules,
              displayModules: halftoneArt.moduleCount,
              text: halftoneArt.text,
            }
          : null;
      case "doodle":
      case "icons":
        return artResult && artResult.look === variant && artSvg
          ? {
              ...square,
              current: artResult.key === artKey,
              svg: artSvg,
              scanSvg: artSvg,
              scanModules: artResult.modules,
              displayModules: artResult.art.size,
              text: artResult.text,
            }
          : null;
      case "blocks":
        return blocksResult && blocksResult.text === normalizedData
          ? {
              ...square,
              current: blocksResult.key === blocksKey,
              svg: blocksResult.svg,
              scanSvg: blocksResult.svg,
              scanModules: blocksResult.modules + margin * 2,
              displayModules: blocksResult.modules,
              text: blocksResult.text,
            }
          : null;
      case "topography":
        return topographyResult && topographySvg && topographyResult.text === normalizedData
          ? {
              width: size,
              height: topographyHeight,
              current: topographyResult.key === JSON.stringify([normalizedData, foreground, backgroundColor, shuffleNonce]),
              svg: topographySvg,
              scanSvg: topographySvg,
              scanModules: topographyResult.modules,
              displayModules: topographyResult.codeModules,
              text: topographyResult.text,
            }
          : null;
    }
  })();

  const transformedBase: OutputView | null = (() => {
    if (!baseOutput || !transformActive) {
      return baseOutput;
    }
    try {
      const transformed = transformSvg(baseOutput.svg, size, transformOptions);
      const height = Math.max(1, Math.round(transformed.height));
      const svg = transformed.svg.replace(/(<svg[^>]*\bheight=")[^"]*(")/i, `$1${height}$2`);
      return {
        ...baseOutput,
        svg,
        scanSvg: svg,
        scanModules: baseOutput.scanModules * transformed.scaleFactor,
        width: Math.round(transformed.width),
        height,
      };
    } catch {
      return baseOutput;
    }
  })();

  const poster =
    transformedBase && posterEnabled
      ? wrapPoster({
          innerSvg: transformedBase.svg,
          innerModules: transformedBase.scanModules,
          width: size,
          template: posterTemplate,
          title: posterTitle,
          subtitle: posterSubtitle,
          footer: posterFooter,
          background: posterBackground,
          accent: posterAccent,
        })
      : null;
  const output: OutputView | null =
    transformedBase && poster
      ? {
          ...transformedBase,
          svg: poster.svg,
          scanSvg: poster.svg,
          scanModules: poster.scanModules,
          width: poster.width,
          height: poster.height,
        }
      : transformedBase;
  const posterFields = Object.entries(poster?.fit ?? {}) as Array<[PosterField, string]>;
  const overflowField = posterFields.find(([, status]) => status === "overflow")?.[0];
  const reducedFields = posterFields.filter(([, status]) => status === "reduced").map(([field]) => POSTER_FIELD_NAMES[field]);

  const drawing =
    variant === "doodle" || variant === "icons"
      ? artGenerating
      : variant === "pixel" || variant === "halftone"
        ? imageBusy
        : variant === "topography"
          ? topographyBusy
          : false;

  const scanStatus = useScanGate(
    output?.scanSvg ?? "",
    output?.scanModules ?? 0,
    output?.text ?? "",
    Boolean(output) && !drawing && !error,
  );

  const usesModules = variant === "classic" || variant === "fluid";
  const isArt = variant === "doodle" || variant === "icons";
  const isTopo = variant === "topography";
  const isBlocks = variant === "blocks";
  const usesMargin = usesModules || isBlocks;
  const usesEcc = usesModules || isBlocks;
  const blockColors = isBlocks ? BLOCK_PALETTES.find(({ id }) => id === blockPalette)?.colors ?? [] : [];
  const codeColors = usesModules
    ? gradient
      ? [gradient.from, gradient.to, effectiveFinderColor]
      : [foreground, effectiveFinderColor]
    : isBlocks
      ? [foreground, ...blockColors]
      : [isArt ? ink : foreground];
  const codeBackground = isArt || (usesModules && backgroundMode === "none") ? "#ffffff" : backgroundColor;
  const contrast = Math.min(...codeColors.map((color) => contrastRatio(color, codeBackground)));
  const contrastNote = contrastWarning(codeColors, codeBackground);
  const posterContrastLow = posterEnabled && contrastRatio(posterAccent, posterBackground) < 4.5;
  const advice = scanAdvice({
    variant,
    contrastNote,
    ink,
    iconFill,
    posterContrastLow,
    margin,
    hasLogo: Boolean(logoSrc),
    logoSizeRatio,
    errorCorrection,
    shape,
    finderShape,
  });

  const warnings = [
    contrastNote,
    usesMargin && margin < 4 ? "Quiet zone is below 4 modules. Use at least 4 for reliable scanning." : null,
    usesModules && backgroundMode === "none"
      ? "Transparent background is scan-checked on white. Keep it on a light surface."
      : null,
    variant === "classic" && logoSrc && errorCorrection !== "H"
      ? "Logo with error correction below H may fail on some phones."
      : null,
    variant === "icons" && contrastRatio(ink, iconFill) < 3
      ? "Icon fill is too close to the ink colour; choose a lighter fill."
      : null,
    posterContrastLow ? "Poster text has low contrast against the poster background." : null,
    reducedFields.length ? `Poster ${reducedFields.join(" and ")} made smaller to fit.` : null,
  ].filter((warning): warning is string => Boolean(warning));

  const messageTrimmed = message.trim().replace(/ +/g, " ");
  const messageNote =
    messageTrimmed && writable(messageTrimmed) !== messageTrimmed ? "Skipped what the pen can’t write." : "";
  const messagePlaceholder = defaultMessage(normalizeQRText(data), variant === "icons" ? "icons" : "doodle");
  const needsImage = variant === "pixel" || variant === "halftone";
  const missingImage = needsImage && !imageSrc && !error;
  const exportSlug = (hostOf(normalizedData) || "code").replace(/[^a-z0-9.-]/gi, "").toLowerCase() || "code";
  const exportName = `qr-${variant}${posterEnabled ? "-poster" : ""}-${exportSlug}`;

  const resetColors = () => {
    setColorResetSignal((signal) => signal + 1);
    setPaintMode("solid");
    setGradientEnd("#104f91");
    angleField.reset();
    setForeground("#111827");
    setFinderColor("#111827");
    setEyesMatchForeground(true);
    setBackgroundMode("colored");
    setBackgroundColor("#F8FAFC");
    setInk("#000000");
    setIconFill("#ffd65c");
  };

  const fixes: Record<FixKind, () => void> = {
    colors: resetColors,
    "poster-colors": () => {
      setColorResetSignal((signal) => signal + 1);
      setPosterBackground("#f6f3ec");
      setPosterAccent("#1c1a17");
    },
    margin: () => marginField.reset(),
    ecc: () => setErrorCorrection("H"),
    "logo-size": () => setLogoSizeRatio(20),
    shapes: () => {
      setShape("rounded");
      setFinderShape("square");
    },
  };

  const hexError = "Enter a colour like #1a2b3c.";
  const fieldError = (() => {
    const candidates: Array<[string, string, string | null, string]> = [
      ["Export width", "output", sizeError, "size"],
      ["Margin", "output", usesMargin ? marginField.error : null, "margin"],
      ["Gradient angle", "colour", usesModules && paintMode === "linear" ? angleField.error : null, "gradient-angle"],
      ["Custom SVG path", "style", variant === "classic" && shape === "custom" ? pathFieldError : null, "custom-path"],
      ["ViewBox", "style", variant === "classic" && shape === "custom" ? viewBoxFieldError : null, "custom-viewbox"],
      ...[...invalidHex].map((id): [string, string, string, string] =>
        id.startsWith("poster-")
          ? ["poster colour", "frame", hexError, id]
          : id === "logo-background"
            ? ["logo plate colour", "logo", hexError, id]
            : ["colour", "colour", hexError, id],
      ),
    ];
    const found = candidates.find(([, , message]) => message);
    return found
      ? { label: found[0], section: found[1], message: found[2] as string, focusId: found[3] }
      : null;
  })();
  const problemSection = fieldError?.section ?? (overflowField ? "frame" : null);
  useEffect(() => {
    if (problemSection) {
      toggleSection(problemSection, true);
    }
  }, [problemSection, toggleSection]);
  const missingImageMessage = `Upload an image to build ${variant === "pixel" ? "Pixel Art" : "Photo Halftone"}`;
  const readingFile = (variant === "classic" && logoAsset.reading) || (needsImage && imageAsset.reading);
  // Typed content is debounced and generation is asynchronous, so older artwork can still be on screen.
  const stale = Boolean(output) && (!output?.current || !contentSynced);

  const exportBlockReason = fieldError
    ? `Fix the ${fieldError.label} field to download.`
    : readingFile
      ? "Download unlocks when the file has loaded."
      : drawing
        ? "Download unlocks when drawing finishes."
        : error
          ? output
            ? error
            : "Download unlocks once there is a code."
          : stale
            ? "Updating the preview…"
            : !output
              ? missingImage
                ? "Add an image to download."
                : "Download unlocks once there is a code."
              : overflowField
                ? `Shorten the poster ${POSTER_FIELD_NAMES[overflowField]} to download.`
                : scanStatus === "fail"
                  ? "Fix the scan problem to download."
                  : scanStatus !== "pass"
                    ? "Download unlocks when the scan check finishes."
                    : null;
  // One frozen description of the file; both formats are made from it and nothing else.
  const snapshot =
    exportBlockReason === null && output
      ? { svg: output.svg, width: output.width, height: output.height, name: exportName, text: output.text }
      : null;
  const canExport = snapshot !== null;

  const latestRef = useRef<typeof snapshot>(null);
  latestRef.current = snapshot;
  // A note is about one design. "The design changed" is raised during a change, so it waits for that to settle first.
  const noteSettled = useRef<string | null>(null);
  useEffect(() => {
    setCopied(false);
    setExportNote((note) => (note?.startsWith(CHANGED_NOTE) ? note : null));
  }, [output?.svg]);
  useEffect(() => {
    if (!exportNote?.startsWith(CHANGED_NOTE)) {
      noteSettled.current = null;
    } else if (noteSettled.current === null) {
      noteSettled.current = snapshot?.svg ?? null;
    } else if (output?.svg !== noteSettled.current) {
      setExportNote(null);
    }
  }, [exportNote, snapshot?.svg, output?.svg]);

  const handleSvgExport = () => {
    if (!snapshot) {
      return;
    }
    downloadBlob(svgBlob(snapshot.svg), `${snapshot.name}.svg`);
    setExportNote(`SVG downloaded: ${snapshot.name}.svg`);
  };

  const handlePngExport = async () => {
    if (!snapshot) {
      return;
    }
    const unchanged = () => latestRef.current?.svg === snapshot.svg && latestRef.current.name === snapshot.name;
    try {
      const blob = await svgToPngBlob(snapshot.svg, snapshot.width, snapshot.height, undefined, snapshot.text);
      if (!unchanged()) {
        setExportNote(`${CHANGED_NOTE} while the PNG was being made. Download it again.`);
        return;
      }
      downloadBlob(blob, `${snapshot.name}.png`);
      setExportNote(`PNG downloaded: ${snapshot.name}.png`);
    } catch (unknownError: unknown) {
      const message = unknownError instanceof Error ? unknownError.message : "";
      setExportNote(
        message.includes("read at this size")
          ? `PNG cannot be read at ${snapshot.width}×${snapshot.height} px. Increase Export width or simplify the design.`
          : "PNG could not be created. Try a smaller width.",
      );
    }
  };

  const drawingLabel = isTopo
    ? "Surveying terrain…"
    : needsImage
      ? "Processing image…"
      : artAttempt
        ? `Drawing… attempt ${artAttempt} of ${ART_ROUNDS}`
        : "Drawing…";
  const stopped = error === DRAWING_STOPPED;
  const checking = Boolean(output) && !drawing && !error && (stale || scanStatus === "checking");
  const verdict: { tone: "pass" | "fail" | "checking"; label: string } = drawing
    ? { tone: "checking", label: isTopo ? "Surveying…" : needsImage ? "Processing…" : "Drawing…" }
    : fieldError
      ? { tone: "fail", label: `Fix the ${fieldError.label} field` }
      : stopped
        ? { tone: "checking", label: "Drawing stopped" }
        : error
          ? { tone: "fail", label: output ? "Can’t update the code" : "No code yet" }
          : missingImage
            ? { tone: "checking", label: "Waiting for an image" }
            : checking
              ? { tone: "checking", label: "Checking scan…" }
              : overflowField
                ? { tone: "fail", label: "Poster text does not fit" }
                : scanStatus === "pass"
                  ? { tone: "pass", label: "Scan check passed" }
                  : scanStatus === "fail"
                    ? { tone: "fail", label: "Scan check failed" }
                    : { tone: "checking", label: "Preparing…" };
  const failed = !drawing && !stale && !error && Boolean(output) && scanStatus === "fail";
  const scanMessage = (() => {
    const notes = warnings.filter((warning) => warning !== advice.message).map((warning) => ` Warning: ${warning}`).join("");
    if (overflowField) {
      return `Poster ${POSTER_FIELD_NAMES[overflowField]} does not fit.${notes}`;
    }
    if (scanStatus === "pass") {
      return `Scan passed.${notes}`;
    }
    if (scanStatus === "fail") {
      return `Scan check failed: ${advice.message}${notes}`;
    }
    // "Checking" is transient and stays silent.
    return scanStatus === "checking" ? null : "";
  })();
  const uploadError = variant === "classic" ? logoAsset.error : needsImage ? imageAsset.error : null;
  const statusMessage = fieldError
    ? `${fieldError.label}: ${fieldError.message}`
    : drawing
      ? isTopo
        ? "Surveying topography terrain"
        : `Drawing ${variant}${artAttempt ? `, attempt ${artAttempt} of ${ART_ROUNDS}` : ""}`
      : error ?? (missingImage ? missingImageMessage : stale ? null : scanMessage);
  // A lingering upload error must not silence later status changes.
  const liveMessage = useAnnouncement(
    uploadError ? [uploadError, statusMessage].filter(Boolean).join(". ") : statusMessage,
  );

  const thumbnail = useMemo(
    () => (output ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(output.svg)}` : ""),
    [output?.svg],
  );

  useEffect(() => {
    const mat = matRef.current;
    if (!mat || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        const next = entry.intersectionRatio < 0.35 && entry.boundingClientRect.top < 0;
        if (!next) {
          const dock = document.querySelector<HTMLElement>(".dock");
          const active = document.activeElement;
          if (dock && active && dock.contains(active)) {
            pendingDockFocusRef.current = active.getAttribute("aria-label")?.includes("PNG") ? "png" : "svg";
          }
        }
        setDockVisible(next);
      },
      { threshold: [0, 0.35, 1] },
    );
    observer.observe(mat);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (dockVisible) {
      return;
    }
    const target = pendingDockFocusRef.current;
    if (!target) {
      return;
    }
    pendingDockFocusRef.current = null;
    (target === "png" ? previewPngRef.current : previewSvgRef.current)?.focus();
  }, [dockVisible]);

  // The dock is fixed to the bottom edge; a field focused underneath it is scrolled clear.
  const revealFocused = (event: FocusEvent) => {
    const dock = document.querySelector<HTMLElement>(".dock.visible")?.getBoundingClientRect();
    if (!dock?.height) {
      return;
    }
    const covered = (event.target as HTMLElement).getBoundingClientRect().bottom - dock.top;
    if (covered > 0) {
      window.scrollBy({ top: covered + 12 });
    }
  };

  const showPreviewTarget = () => {
    previewHeadingRef.current?.focus({ preventScroll: true });
    matRef.current?.scrollIntoView({ block: "center" });
  };

  useEffect(() => {
    setCameraAvailable(typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia));
  }, []);

  const stopCamera = useCallback(() => {
    cameraRequestRef.current += 1;
    if (cameraTimerRef.current !== null) {
      window.clearInterval(cameraTimerRef.current);
      cameraTimerRef.current = null;
    }
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!cameraActive) {
      return;
    }
    const video = videoRef.current;
    const stream = cameraStreamRef.current;
    if (!video || !stream) {
      return;
    }
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      setQrImportError("Camera frames could not be read in this browser. Read a QR image instead.");
      stopCamera();
      return;
    }
    let stopped = false;
    const scan = () => {
      if (stopped || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        return;
      }
      const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.max(24, Math.round(video.videoWidth * scale));
      const height = Math.max(24, Math.round(video.videoHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.drawImage(video, 0, 0, width, height);
      const frame = context.getImageData(0, 0, width, height);
      const decoded = decodeQrPixels({ data: frame.data, width, height });
      if (decoded !== null) {
        stopped = true;
        stopCamera();
        setData(decoded);
        setQrImportError(null);
        setQrImportNote(
          `Read QR from camera: ${describeQrContent(decoded)} · ${decoded.length} character${decoded.length === 1 ? "" : "s"} encoded.`,
        );
      }
    };
    const timer = window.setInterval(scan, 250);
    cameraTimerRef.current = timer;
    return () => {
      stopped = true;
      if (cameraTimerRef.current !== null) {
        window.clearInterval(cameraTimerRef.current);
        cameraTimerRef.current = null;
      }
    };
  }, [cameraActive, stopCamera]);

  useEffect(
    () => () => {
      cameraRequestRef.current += 1;
      if (cameraTimerRef.current !== null) {
        window.clearInterval(cameraTimerRef.current);
        cameraTimerRef.current = null;
      }
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    },
    [],
  );

  const importQrFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    stopCamera();
    const job = ++qrImportJobRef.current;
    setQrImporting(true);
    setQrImportError(null);
    setQrImportNote(null);
    try {
      const decoded = await decodeQrFile(file);
      if (job !== qrImportJobRef.current) {
        return;
      }
      setData(decoded);
      setQrImportError(null);
      setQrImportNote(
        `Read QR: ${describeQrContent(decoded)} · ${decoded.length} character${decoded.length === 1 ? "" : "s"} encoded.`,
      );
    } catch (unknownError: unknown) {
      if (job !== qrImportJobRef.current) {
        return;
      }
      setQrImportError(
        unknownError instanceof Error ? unknownError.message : "Could not read a QR code from that image.",
      );
    } finally {
      if (job === qrImportJobRef.current) {
        setQrImporting(false);
      }
    }
  };

  const toggleCamera = async () => {
    if (cameraActive) {
      stopCamera();
      return;
    }
    setQrImportError(null);
    setQrImportNote(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setQrImportError("Camera is not available in this browser. Read a QR image instead.");
      return;
    }
    const request = ++cameraRequestRef.current;
    setQrImporting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (request !== cameraRequestRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      stream.getVideoTracks().forEach((track) => track.addEventListener("ended", stopCamera, { once: true }));
      setCameraActive(true);
      setQrImporting(false);
    } catch {
      if (request !== cameraRequestRef.current) {
        return;
      }
      setQrImporting(false);
      setQrImportError("Camera permission was blocked or no camera is available. Read a QR image instead.");
    }
  };

  const handleContentChange = (value: string) => {
    stopCamera();
    setData(value);
    setQrImportError(null);
    setQrImportNote(null);
  };

  const handleContentPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const imageItem = Array.from(event.clipboardData.items).find(
      (item) => item.kind === "file" && item.type.startsWith("image/"),
    );
    const file = imageItem?.getAsFile();
    if (file) {
      event.preventDefault();
      void importQrFile(file);
    }
  };

  const handleContentDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes("Files")) {
      return;
    }
    event.preventDefault();
    setContentOver(true);
  };

  const handleContentDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setContentOver(false);
    }
  };

  const handleContentDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setContentOver(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      void importQrFile(file);
    }
  };

  const colorProps = { resetSignal: colorResetSignal, onInvalid: reportHex };
  const sectionProps = (id: string) => ({
    id,
    open: Boolean(openSections[id]),
    onToggle: (sectionId: string, open: boolean) => {
      if (!open && sectionId === problemSection) {
        return;
      }
      toggleSection(sectionId, open);
    },
    problem: problemSection === id,
    locked: problemSection === id,
  });
  const transparent = backgroundMode === "none" && usesModules && !posterEnabled;
  const outputSummary = [`${size} px`, usesMargin ? `margin ${margin}` : null, usesEcc ? `ECC ${errorCorrection}` : null]
    .filter(Boolean)
    .join(" · ");
  const applyPreset = (code: string, paper: string) => {
    setColorResetSignal((signal) => signal + 1);
    setForeground(code);
    setFinderColor(code);
    setEyesMatchForeground(true);
    setPaintMode("solid");
    setBackgroundMode("colored");
    setBackgroundColor(paper);
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#qr-data">
        Skip to content field
      </a>
      <header className="topbar workspace">
        <h1>QR Shape Studio</h1>
        <a
          href="#how-it-works"
          onClick={() => {
            const explainer = document.getElementById("how-it-works");
            if (explainer instanceof HTMLDetailsElement) {
              explainer.open = true;
            }
          }}
        >
          How it works
        </a>
      </header>

      <main className="workspace" onFocus={revealFocused}>
        <div className="brief">
          <div
            className={contentOver ? "field-group content-field over" : "field-group content-field"}
            onDragOver={handleContentDragOver}
            onDragLeave={handleContentDragLeave}
            onDrop={handleContentDrop}
          >
            <FieldHead help="content">
              <label htmlFor="qr-data">Content</label>
              <div className="qr-input-tools">
                <label className="qr-file-target" htmlFor="qr-input-file" aria-disabled={qrImporting}>
                  <ScanLine size={16} aria-hidden="true" />
                  <span>{qrImporting ? "Reading…" : "Read QR"}</span>
                  <input
                    id="qr-input-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                    aria-label="Read an existing QR image"
                    disabled={qrImporting}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      void importQrFile(file);
                    }}
                  />
                </label>
                {cameraAvailable ? (
                  <button
                    className="qr-camera-button"
                    type="button"
                    aria-label={cameraActive ? "Stop camera" : "Scan an existing QR with camera"}
                    title={cameraActive ? "Stop camera" : "Scan with camera"}
                    aria-pressed={cameraActive}
                    disabled={qrImporting && !cameraActive}
                    onClick={() => {
                      void toggleCamera();
                    }}
                  >
                    {cameraActive ? <X size={16} aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}
                  </button>
                ) : null}
              </div>
            </FieldHead>
            <textarea
              id="qr-data"
              value={data}
              onChange={(event) => handleContentChange(event.target.value)}
              onPaste={handleContentPaste}
              rows={2}
              spellCheck={false}
              aria-describedby={qrImportError || qrImportNote ? "qr-input-status" : undefined}
            />
            {cameraActive ? (
              <div className="qr-camera">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  aria-label="Camera viewfinder for reading a QR code"
                />
                <p className="field-note">Hold the QR code inside the frame. Video stays on this device.</p>
              </div>
            ) : null}
            {qrImportError ? (
              <p className="inline-error" id="qr-input-status" role="alert">
                {qrImportError}
              </p>
            ) : qrImportNote ? (
              <p className="field-note" id="qr-input-status" role="status">
                {qrImportNote}
              </p>
            ) : null}
            {normalizedData && normalizedData !== data.trim() ? (
              <p className="field-note">
                Encodes: <code>{normalizedData}</code>
              </p>
            ) : null}
          </div>

          <fieldset className="field-group variant-picker">
            <legend>Style</legend>
            <div className="variant-grid">
              {VARIANTS.map((option) => (
                <button
                  aria-pressed={variant === option.value}
                  key={option.value}
                  onClick={() => {
                    if (option.value === variant) {
                      return;
                    }
                    setVariant(option.value);
                    setError(null);
                    setExportNote(null);
                  }}
                  title={option.detail}
                  type="button"
                >
                  <img alt="" src={option.thumb} width="56" height="56" />
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="layout">
          <section className={isArt || isTopo ? "panel preview-panel with-tools" : "panel preview-panel"} aria-labelledby="preview-heading">
            <h2 className="sr-only" id="preview-heading" ref={previewHeadingRef} tabIndex={-1}>
              Preview
            </h2>

            <div className="proof-head">
              <div id="scan-status">
                <p className={`scan-badge ${verdict.tone}`}>{verdict.label}</p>
              </div>
              <HelpTip topic="scan" />
              <p className="proof-meta">
                {output && output.displayModules
                  ? `${output.displayModules}×${output.displayModules} modules · ${output.width}×${output.height} px`
                  : ""}
              </p>
            </div>

            <div
              ref={matRef}
              aria-busy={drawing}
              className={["preview", drawing || (stale && !error) ? "busy" : "", failed ? "failed" : ""].filter(Boolean).join(" ")}
              onDragOver={needsImage ? (event) => event.preventDefault() : undefined}
              onDrop={
                needsImage
                  ? (event) => {
                      event.preventDefault();
                      void imageAsset.load(event.dataTransfer.files[0]);
                    }
                  : undefined
              }
            >
              {output ? (
                <div
                  className={transparent ? "svg-canvas transparent" : "svg-canvas"}
                  role="img"
                  aria-label={`${posterEnabled ? "Poster with QR code" : "QR code"} for ${output.text}`}
                  style={{ "--ratio": output.width / output.height } as CSSProperties}
                  // The wrapper carries the accessible name; the drawing inside would only repeat it.
                  dangerouslySetInnerHTML={{ __html: output.svg.replace("<svg", '<svg aria-hidden="true"') }}
                />
              ) : error ? (
                <div className={stopped ? "error-state neutral" : "error-state"}>
                  <p>{error}</p>
                  {(isArt || isTopo || isBlocks) && !stopped ? (
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => {
                        setVariant("classic");
                        setError(null);
                        previewHeadingRef.current?.focus();
                      }}
                    >
                      Use Classic instead
                    </button>
                  ) : null}
                </div>
              ) : missingImage ? (
                <div className="empty-state">
                  <p>Add an image to build {variant === "pixel" ? "Pixel Art" : "Photo Halftone"}.</p>
                  {imageAsset.error ? <p className="inline-error">{imageAsset.error}</p> : null}
                  <button
                    ref={chooseImageRef}
                    className="secondary-button"
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <ImagePlus size={16} aria-hidden="true" />
                    Choose image
                  </button>
                </div>
              ) : (
                <div className="placeholder" aria-hidden="true" />
              )}
              {failed ? (
                <div className="cause">
                  <p>{advice.message}</p>
                  {advice.fix ? (
                    <button
                      ref={resetButtonRef}
                      className="secondary-button scan-fix"
                      type="button"
                      onClick={fixes[advice.fix.kind]}
                    >
                      {advice.fix.label}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {drawing ? (
                <div className="drawing-status">
                  <p>{drawingLabel}</p>
                  {isArt ? <progress max={ART_ROUNDS} value={artAttempt} aria-hidden="true" /> : null}
                </div>
              ) : null}
            </div>

            {isArt || isTopo ? (
              <div className="art-tools">
                <button
                  ref={shuffleRef}
                  className="secondary-button"
                  type="button"
                  aria-disabled={drawing}
                  onClick={() => {
                    if (!drawing) {
                      setShuffleNonce((nonce) => nonce + 1);
                    }
                  }}
                >
                  <Shuffle size={16} aria-hidden="true" />
                  Shuffle
                </button>
                {artGenerating ? (
                  <button
                    ref={cancelButtonRef}
                    className="secondary-button"
                    type="button"
                    onClick={() => artControllerRef.current?.abort()}
                  >
                    <X size={16} aria-hidden="true" />
                    Cancel
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="download">
              <div className="download-actions">
                <button
                  ref={previewSvgRef}
                  className="primary-button"
                  type="button"
                  aria-disabled={!canExport}
                  aria-describedby={canExport ? undefined : "export-reason"}
                  onClick={handleSvgExport}
                >
                  <Download size={16} aria-hidden="true" />
                  Download SVG
                </button>
                <button
                  ref={previewPngRef}
                  className="secondary-button"
                  type="button"
                  aria-disabled={!canExport}
                  aria-describedby={canExport ? undefined : "export-reason"}
                  onClick={() => {
                    void handlePngExport();
                  }}
                >
                  <Download size={16} aria-hidden="true" />
                  Download PNG
                </button>
              </div>
              <div className="download-status">
                <p className="field-note export-reason" id="export-reason">
                  {exportBlockReason}
                </p>
                {fieldError ? (
                  <button
                    className="quiet-button"
                    type="button"
                    onClick={() => {
                      toggleSection(fieldError.section, true);
                      requestAnimationFrame(() => {
                        document.getElementById(fieldError.focusId)?.focus();
                      });
                    }}
                  >
                    Go to {fieldError.label} field
                  </button>
                ) : overflowField ? (
                  <button
                    className="quiet-button"
                    type="button"
                    onClick={() => {
                      toggleSection("frame", true);
                      requestAnimationFrame(() => {
                        document.getElementById(`poster-${overflowField}`)?.focus();
                      });
                    }}
                  >
                    Fix poster {POSTER_FIELD_NAMES[overflowField]}
                  </button>
                ) : null}
                <p className="field-note export-note" role="status">
                  {exportNote}
                </p>
              </div>
            </div>

            <div className="scan-report">
              {needsImage && output && imageAsset.error ? <p className="inline-error">{imageAsset.error}</p> : null}
              {posterContrastLow ? (
                <button ref={resetButtonRef} className="secondary-button" type="button" onClick={fixes["poster-colors"]}>
                  Restore poster colours
                </button>
              ) : null}
              {warnings
                .filter((warning) => !failed || warning !== advice.message)
                .map((warning) => (
                  <p className="field-note warning" key={warning}>
                    {warning}
                  </p>
                ))}
              {scanStatus === "pass" && !stale ? (
                <p className="field-note">A software check, not a guarantee. Test with your phone before printing.</p>
              ) : null}
            </div>
          </section>

          <form className="panel controls" aria-labelledby="settings-heading" onSubmit={(event) => event.preventDefault()}>
            <h2 className="sr-only" id="settings-heading">
              Settings
            </h2>

            {needsImage ? (
              <Section {...sectionProps("image")} title="Image" summary={imageAsset.name || "Required"}>
                <fieldset className="field-group">
                  <legend className="sr-only">Source image</legend>
                  <UploadField
                    id="art-image-upload"
                    label="Upload image"
                    hint="PNG, JPG, WebP or GIF, up to 4 MB. Processed in your browser."
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    inputRef={imageInputRef}
                    src={imageSrc}
                    name={imageAsset.name}
                    error={imageAsset.error}
                    reading={imageAsset.reading}
                    onFile={(file) => void imageAsset.load(file)}
                    onRemove={imageAsset.remove}
                  />
                </fieldset>
                <SliderField
                  id="image-contrast"
                  label="Image contrast"
                  min={0}
                  max={100}
                  value={imageContrast}
                  suffix="%"
                  onChange={setImageContrast}
                />
                <label className="check-row">
                  <input
                    id="image-invert"
                    type="checkbox"
                    checked={imageInvert}
                    onChange={(event) => setImageInvert(event.target.checked)}
                  />
                  Invert image
                </label>
              </Section>
            ) : null}

            <Section
              {...sectionProps("style")}
              title={isArt ? "Drawing" : isTopo ? "Terrain" : isBlocks ? "Blocks" : needsImage ? "Detail" : "Shape"}
              summary={
                variant === "classic"
                  ? `${capitalise(shape)} dots, ${finderShape} eyes`
                  : variant === "doodle"
                    ? doodleMechanism === "lettering"
                      ? "Lettering"
                      : "Marker page"
                    : isTopo
                      ? "Contour map"
                      : isBlocks
                        ? `${capitalise(blockLook)} · ${capitalise(blockPalette)}`
                        : undefined
              }
            >
              {variant === "classic" ? (
                <>
                  <Segmented title="Dot shape" className="tiles five" options={DOT_SHAPES} value={shape} onChange={setShape} />
                  <Segmented
                    title="Eye shape (corners)"
                    className="tiles four"
                    options={EYE_SHAPES}
                    value={finderShape}
                    onChange={setFinderShape}
                  />
                  {shape === "custom" ? (
                    <div className="custom-box">
                      <TextualField
                        id="custom-path"
                        label="Custom SVG path"
                        rows={3}
                        value={customPathInput}
                        error={pathFieldError}
                        onChange={updateCustomPath}
                      />
                      <TextualField
                        id="custom-viewbox"
                        label="ViewBox"
                        value={customViewBoxInput}
                        error={viewBoxFieldError}
                        onChange={updateViewBox}
                      />
                    </div>
                  ) : null}
                </>
              ) : null}
              {variant === "fluid" ? (
                <>
                  <Segmented
                    title="Eye style"
                    className="tiles four"
                    options={EYE_STYLES}
                    value={fluidEyeStyle}
                    onChange={setFluidEyeStyle}
                  />
                  <SliderField
                    id="fluid-radius"
                    label="Corner roundness"
                    min={0}
                    max={50}
                    value={fluidRadius}
                    suffix="%"
                    onChange={setFluidRadius}
                  />
                </>
              ) : null}
              {variant === "pixel" ? (
                <>
                  <FieldHead help="pixel-detail">
                    <span aria-hidden="true">Detail</span>
                  </FieldHead>
                  <fieldset className="field-group bare">
                    <legend className="sr-only">Detail</legend>
                    <div className="segmented">
                      {PIXEL_DETAILS.map((option) => (
                        <button
                          aria-pressed={pixelDetail === option.value}
                          key={option.value}
                          onClick={() => setPixelDetail(option.value)}
                          type="button"
                        >
                          <span>{option.label}</span>
                          <small>{option.detail}</small>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </>
              ) : null}
              {variant === "halftone" ? (
                <SliderField
                  id="halftone-strength"
                  label="Photo strength"
                  help="halftone-strength"
                  min={0}
                  max={100}
                  value={halftoneStrength}
                  suffix="%"
                  onChange={setHalftoneStrength}
                />
              ) : null}
              {isArt ? (
                <>
                  {variant === "doodle" ? (
                    <Segmented
                      title="Mechanism"
                      help="doodle-mechanism"
                      options={DOODLE_MECHANISMS}
                      value={doodleMechanism}
                      onChange={setDoodleMechanism}
                    />
                  ) : null}
                  {usesLettering ? (
                    <div className="field-group">
                      <FieldHead help="lettering-words">
                        <span>Phrases</span>
                      </FieldHead>
                      <div className="lettering-fields">
                        {(
                          [
                            ["top", "Top", "Between the top corners"],
                            ["mid", "Middle", "Full-width middle"],
                            ["bot", "Bottom right", "Beside the lower corner"],
                          ] as const
                        ).map(([key, label, hint]) => (
                          <div className="field-group" key={key}>
                            <label htmlFor={`lettering-${key}`}>
                              {label} <small className="field-hint">{hint}</small>
                            </label>
                            <textarea
                              id={`lettering-${key}`}
                              rows={key === "mid" ? 3 : 2}
                              maxLength={80}
                              value={lettering[key]}
                              placeholder={suggestedLettering[key]}
                              onChange={(event) =>
                                setLettering((previous) => ({ ...previous, [key]: event.target.value }))
                              }
                              spellCheck={false}
                            />
                          </div>
                        ))}
                      </div>
                      <fieldset className="field-group bare">
                        <GroupHead title="Lettering details" help="lettering-look" />
                        <label className="check-row">
                          <input
                            id="lettering-underline"
                            type="checkbox"
                            checked={letteringUnderline}
                            onChange={(event) => setLetteringUnderline(event.target.checked)}
                          />
                          Underline the words
                        </label>
                        <label className="check-row">
                          <input
                            id="lettering-doodles"
                            type="checkbox"
                            checked={letteringDoodles}
                            onChange={(event) => setLetteringDoodles(event.target.checked)}
                          />
                          Fill gaps with small doodles
                        </label>
                      </fieldset>
                    </div>
                  ) : (
                    <div className="field-group">
                      <FieldHead help="message">
                        <label htmlFor="qr-message">Message on the code</label>
                      </FieldHead>
                      <input
                        id="qr-message"
                        type="text"
                        maxLength={44}
                        value={message}
                        placeholder={messagePlaceholder}
                        onChange={(event) => setMessage(event.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                      />
                      {messageNote ? <p className="field-note">{messageNote}</p> : null}
                    </div>
                  )}
                </>
              ) : null}
              {isBlocks ? (
                <>
                  <Segmented
                    title="Block palette"
                    help="blocks-palette"
                    className="tiles four"
                    options={BLOCK_PALETTES.map((palette) => ({
                      value: palette.id,
                      label: palette.name,
                      graphic: (
                        <span
                          className="block-swatch"
                          style={{
                            background: `linear-gradient(90deg, ${palette.colors.slice(0, 4).join(", ")})`,
                          }}
                          aria-hidden="true"
                        />
                      ),
                    }))}
                    value={blockPalette}
                    onChange={setBlockPalette}
                  />
                  {blocksResult ? (
                    <p className="field-note">
                      Version {blocksResult.version} · {blocksResult.blocks} data block
                      {blocksResult.blocks === 1 ? "" : "s"} · {blocksResult.errorCodewords} error-correction codewords.
                      Weave adds pastel byte trails and diamond repair markers; Tiles is the flat block map.
                    </p>
                  ) : null}
                  <Segmented
                    title="Block look"
                    options={[
                      { value: "weave", label: "Weave" },
                      { value: "tiles", label: "Tiles" },
                    ]}
                    value={blockLook}
                    onChange={setBlockLook}
                  />
                </>
              ) : null}
              {isTopo ? (
                <p className="field-note">
                  The contour lines are solved around your link, so the map changes with the content. Use Shuffle above the
                  preview to survey another terrain.
                </p>
              ) : null}
            </Section>

            <Section {...sectionProps("colour")} title="Colour" summary={usesModules ? (paintMode === "solid" ? "Solid" : `${capitalise(paintMode)} gradient`) : undefined}>
              {isArt ? (
                <>
                  <Segmented
                    title="Ink"
                    className="tiles five"
                    options={ART_INKS.map((option) => ({
                      value: option.value as string,
                      label: option.name,
                      graphic: <span className="ink-dot" style={{ background: option.value }} aria-hidden="true" />,
                    }))}
                    value={ink}
                    onChange={setInk}
                  />
                  <ColorField id="custom-ink" label="Custom ink" value={ink} onChange={setInk} {...colorProps} />
                  {variant === "icons" ? (
                    <ColorField id="icon-fill" label="Icon fill" value={iconFill} onChange={setIconFill} {...colorProps} />
                  ) : null}
                  <p className="field-note">Use a dark ink. The drawing sits on white.</p>
                </>
              ) : (
                <>
                  <div className="presets" role="group" aria-label="Colour presets">
                    {COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        aria-label={preset.name}
                        title={preset.name}
                        onClick={() => applyPreset(preset.code, preset.background)}
                      >
                        <span style={{ backgroundColor: preset.background, color: preset.code }} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                  <ColorField
                    id={needsImage ? "image-foreground" : "foreground"}
                    label={isTopo || isBlocks ? "Ink" : "Foreground"}
                    value={foreground}
                    onChange={setForeground}
                    {...colorProps}
                  />
                  {usesModules ? (
                    <Segmented
                      title="Export background"
                      options={[
                        { value: "colored", label: "Solid colour" },
                        { value: "none", label: "Transparent" },
                      ]}
                      value={backgroundMode}
                      onChange={setBackgroundMode}
                    />
                  ) : null}
                  {needsImage || isTopo || isBlocks || backgroundMode === "colored" ? (
                    <>
                      <ColorField
                        id={needsImage ? "image-background" : "background"}
                        label={isTopo || isBlocks ? "Paper" : "Background"}
                        value={backgroundColor}
                        onChange={setBackgroundColor}
                        {...colorProps}
                      />
                      <div className="contrast-row">
                        <span>Contrast {contrast.toFixed(1)}:1</span>
                        <button
                          className="quiet-button"
                          type="button"
                          onClick={() => {
                            setColorResetSignal((signal) => signal + 1);
                            setForeground(backgroundColor);
                            setBackgroundColor(foreground);
                          }}
                        >
                          Swap colours
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="field-note">Place a transparent code on a light, plain surface.</p>
                  )}
                </>
              )}
              {usesModules ? (
                <>
                  <label className="check-row">
                    <input
                      id="eyes-match-foreground"
                      type="checkbox"
                      checked={eyesMatchForeground}
                      onChange={(event) => {
                        if (!event.target.checked) {
                          setFinderColor(foreground);
                        }
                        setEyesMatchForeground(event.target.checked);
                      }}
                    />
                    Eyes match foreground
                  </label>
                  {!eyesMatchForeground ? (
                    <ColorField id="finder-color" label="Eye colour" value={finderColor} onChange={setFinderColor} {...colorProps} />
                  ) : null}
                  <Segmented title="Fill style" options={PAINT_MODES} value={paintMode} onChange={setPaintMode} />
                  {paintMode !== "solid" ? (
                    <>
                      <ColorField id="gradient-end" label="Gradient to" value={gradientEnd} onChange={setGradientEnd} {...colorProps} />
                      {paintMode === "linear" ? (
                        <NumberField
                          id="gradient-angle"
                          label="Gradient angle"
                          min={0}
                          max={360}
                          value={angleField.input}
                          error={angleField.error}
                          onChange={angleField.update}
                        />
                      ) : null}
                    </>
                  ) : null}
                </>
              ) : null}
            </Section>

            {variant === "classic" ? (
              <Section {...sectionProps("logo")} title="Logo" summary={logoAsset.name || "None"}>
                <fieldset className="field-group">
                  <GroupHead title="Centre logo" help="logo" />
                  <UploadField
                    id="logo-upload"
                    label="Upload logo"
                    hint="PNG, JPG, WebP, GIF or SVG, up to 1 MB."
                    accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                    inputRef={logoAsset.inputRef}
                    src={logoSrc}
                    name={logoAsset.name}
                    error={logoAsset.error}
                    reading={logoAsset.reading}
                    onFile={(file) => void logoAsset.load(file)}
                    onRemove={logoAsset.remove}
                  />
                </fieldset>
                {logoSrc ? (
                  <>
                    <SliderField id="logo-size" label="Logo size" min={8} max={32} value={logoSizeRatio} suffix="%" onChange={setLogoSizeRatio} />
                    <SliderField
                      id="logo-padding"
                      label="Clear space"
                      min={0}
                      max={80}
                      value={logoPaddingRatio}
                      suffix="%"
                      onChange={setLogoPaddingRatio}
                    />
                    <label className="check-row">
                      <input
                        id="logo-show-plate"
                        type="checkbox"
                        checked={logoShowPlate}
                        onChange={(event) => setLogoShowPlate(event.target.checked)}
                      />
                      Show plate behind logo
                    </label>
                    {logoShowPlate ? (
                      <ColorField
                        id="logo-background"
                        label="Logo plate"
                        value={logoBackgroundColor}
                        onChange={setLogoBackgroundColor}
                        {...colorProps}
                      />
                    ) : null}
                  </>
                ) : null}
              </Section>
            ) : null}

            <Section
              {...sectionProps("frame")}
              title="Poster"
              summary={FRAMES.find((frame) => frame.value === (posterEnabled ? posterTemplate : "none"))?.label}
            >
              <fieldset className="field-group">
                <GroupHead title="Poster frame" help="poster" />
                <div className="tiles four">
                  {FRAMES.map((frame) => {
                    const selected = frame.value === (posterEnabled ? posterTemplate : "none");
                    return (
                      <button
                        aria-pressed={selected}
                        key={frame.value}
                        type="button"
                        onClick={() => {
                          setPosterEnabled(frame.value !== "none");
                          if (frame.value !== "none") {
                            setPosterTemplate(frame.value);
                          }
                        }}
                      >
                        {frame.graphic}
                        <span>{frame.label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              {posterEnabled ? (
                <>
                  {(
                    [
                      ["title", "Headline", 40, posterTitle, setPosterTitle, ""],
                      ["subtitle", "Subtitle", 80, posterSubtitle, setPosterSubtitle, "Optional"],
                      ["footer", "Call to action", 48, posterFooter, setPosterFooter, ""],
                    ] as const
                  ).map(([field, label, limit, value, update, placeholder]) => (
                    <div className="field-group" key={field}>
                      <div className="field-head">
                        <label htmlFor={`poster-${field}`}>{label}</label>
                        <span className="label-count" id={`poster-${field}-count`}>
                          {value.length}/{limit}
                        </span>
                      </div>
                      <input
                        id={`poster-${field}`}
                        aria-describedby={
                          overflowField === field
                            ? `poster-${field}-count poster-${field}-error`
                            : `poster-${field}-count`
                        }
                        aria-invalid={overflowField === field}
                        type="text"
                        maxLength={limit}
                        value={value}
                        placeholder={placeholder}
                        onChange={(event) => update(event.target.value)}
                      />
                      {overflowField === field ? (
                        <p className="inline-error" id={`poster-${field}-error`} role="alert">
                          This text does not fit the poster even at the smallest size. Shorten it to download.
                        </p>
                      ) : null}
                    </div>
                  ))}
                  <ColorField id="poster-background" label="Poster background" value={posterBackground} onChange={setPosterBackground} {...colorProps} />
                  <ColorField id="poster-accent" label="Poster text" value={posterAccent} onChange={setPosterAccent} {...colorProps} />
                </>
              ) : null}
            </Section>

            <Section
              {...sectionProps("transform")}
              title="Transform"
              summary={transformActive ? "Tilted" : "None"}
            >
              <SliderField
                id="rotation"
                label="Rotation"
                help="transform"
                min={-15}
                max={15}
                value={rotation}
                suffix="°"
                onChange={setRotation}
              />
              <SliderField id="skew-x" label="Skew X" min={-12} max={12} value={skewX} suffix="°" onChange={setSkewX} />
              <SliderField id="skew-y" label="Skew Y" min={-12} max={12} value={skewY} suffix="°" onChange={setSkewY} />
              <SliderField id="scale" label="Scale" min={80} max={100} value={scalePercent} suffix="%" onChange={setScalePercent} />
              {transformActive ? (
                <button
                  className="quiet-button"
                  type="button"
                  onClick={() => {
                    setRotation(0);
                    setSkewX(0);
                    setSkewY(0);
                    setScalePercent(100);
                  }}
                >
                  Reset transform
                </button>
              ) : (
                <p className="field-note">Keep transforms gentle: the scan check validates each change.</p>
              )}
            </Section>

            <Section {...sectionProps("output")} title="Output" summary={outputSummary}>
              <Segmented title="Width presets" options={SIZE_PRESETS} value={sizeError ? 0 : size} onChange={(value) => updateSize(String(value))} />
              <SizeField id="size" label="Export width (px)" value={sizeInput} error={sizeError} onChange={updateSize} />
              {usesMargin ? (
                <NumberField
                  id="margin"
                  label="Margin"
                  help="margin"
                  min={0}
                  max={16}
                  value={marginField.input}
                  error={marginField.error}
                  onChange={marginField.update}
                />
              ) : null}
              {usesEcc ? (
                <Segmented title="Error correction" help="ecc" options={ERROR_LEVELS} value={errorCorrection} onChange={setErrorCorrection} />
              ) : null}
              <details className="code-drawer" onToggle={(event) => setSourceOpen(event.currentTarget.open)}>
                <summary>
                  <FileCode2 size={16} aria-hidden="true" />
                  SVG source
                </summary>
                {sourceOpen ? (
                  <>
                    <button
                      className="quiet-button"
                      type="button"
                      aria-disabled={!canExport}
                      aria-describedby={canExport ? undefined : "export-reason"}
                      onClick={() => {
                        if (!snapshot) {
                          return;
                        }
                        void navigator.clipboard?.writeText(snapshot.svg).then(() => setCopied(true));
                      }}
                    >
                      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                      {copied ? "Copied" : "Copy SVG"}
                    </button>
                    <pre tabIndex={0} role="region" aria-label="SVG source code">
                      {output?.svg ?? ""}
                    </pre>
                  </>
                ) : null}
              </details>
            </Section>
          </form>
        </div>
        <p className="sr-only" role="status">
          {liveMessage}
        </p>
      </main>

      <div className={dockVisible ? "dock visible" : "dock"}>
        <button className="dock-proof" type="button" aria-label="View preview" onClick={showPreviewTarget}>
          {thumbnail ? <img alt="" src={thumbnail} /> : null}
        </button>
        {/* Announced by the status regions above; this is the sighted copy for when they are off screen. */}
        <p aria-hidden="true">{exportNote ?? verdict.label}</p>
        <button className="primary-button" type="button" aria-label="Download SVG now" aria-disabled={!canExport} aria-describedby={canExport ? undefined : "export-reason"} onClick={handleSvgExport}>
          SVG
        </button>
        <button
          className="secondary-button"
          type="button"
          aria-label="Download PNG now"
          aria-disabled={!canExport}
          aria-describedby={canExport ? undefined : "export-reason"}
          onClick={() => void handlePngExport()}
        >
          PNG
        </button>
      </div>
    </div>
  );
}

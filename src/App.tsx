import { Download, FileCode2, ImagePlus, Shuffle, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ColorField } from "./components/ColorField";
import { FieldHead, GroupHead } from "./components/FieldHead";
import { HelpTip } from "./components/HelpTip";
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
import { generateFluidQRCode, type FluidEyeStyle } from "./core/qr/fluid";
import { wrapPoster, type PosterTemplate } from "./core/poster";
import { generateQArt, renderQArtSvg, type PixelDetail, type QArtResult } from "./core/qart";
import { generateHalftone, renderHalftoneSvg, type HalftoneResult } from "./core/halftone";
import { writable } from "./core/doodle/engine/index.js";
import {
  ART_INKS,
  ART_ROUNDS,
  defaultMessage,
  generateArt,
  hostOf,
  normalizeQRText,
  renderArtSvg,
  type GeneratedArt,
} from "./core/doodle/generate";
import { contrastRatio, contrastWarning } from "./core/scan/contrast";
import { useAnnouncement } from "./hooks/useAnnouncement";
import { useNumberInput } from "./hooks/useNumberInput";
import { useScanGate } from "./hooks/useScanGate";

type Variant = "classic" | "fluid" | "pixel" | "halftone" | "doodle" | "icons";
type PaintMode = "solid" | "linear" | "radial";

const VARIANTS: Array<{ value: Variant; label: string; detail: string }> = [
  { value: "classic", label: "Classic", detail: "Shapes & logo" },
  { value: "fluid", label: "Fluid", detail: "Connected modules" },
  { value: "pixel", label: "Pixel Art", detail: "Image in code" },
  { value: "halftone", label: "Halftone", detail: "Photo texture" },
  { value: "doodle", label: "Doodle", detail: "Hand-drawn" },
  { value: "icons", label: "Icons", detail: "Flat colour" },
];

const ERROR_LEVELS: Array<{ value: ErrorCorrection; label: string; detail: string }> = [
  { value: "L", label: "L", detail: "~7%" },
  { value: "M", label: "M", detail: "~15%" },
  { value: "Q", label: "Q", detail: "~25%" },
  { value: "H", label: "H", detail: "~30%" },
];

const DOT_SHAPES: Array<{ value: DotShape; label: string }> = [
  { value: "square", label: "Square" },
  { value: "rounded", label: "Rounded" },
  { value: "circle", label: "Circle" },
  { value: "diamond", label: "Diamond" },
  { value: "custom", label: "Custom" },
];

const EYE_STYLES: Array<{ value: FluidEyeStyle; label: string }> = [
  { value: "rounded", label: "Rounded" },
  { value: "circle", label: "Circle" },
  { value: "square", label: "Square" },
];

const POSTER_TEMPLATES: Array<{ value: PosterTemplate; label: string; detail: string }> = [
  { value: "stack", label: "Stack", detail: "Portrait" },
  { value: "wide", label: "Wide", detail: "Landscape" },
  { value: "circle", label: "Circle", detail: "Badge" },
];

const PIXEL_DETAILS: Array<{ value: PixelDetail; label: string; detail: string }> = [
  { value: "low", label: "Low", detail: "37×37" },
  { value: "medium", label: "Medium", detail: "53×53" },
  { value: "high", label: "High", detail: "69×69" },
];

const PAINT_MODES: Array<{ value: PaintMode; label: string; detail: string }> = [
  { value: "solid", label: "Solid", detail: "Flat" },
  { value: "linear", label: "Linear", detail: "Gradient" },
  { value: "radial", label: "Radial", detail: "Gradient" },
];

const CUSTOM_PRESET = {
  path: "M0.5 0 L1 0.5 L0.5 1 L0 0.5 Z",
  viewBox: "0 0 1 1",
};

const MAX_LOGO_BYTES = 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

interface OutputView {
  svg: string;
  scanSvg: string;
  scanModules: number;
  displayModules: number;
  text: string;
  width: number;
  height: number;
}

function parseSvgSize(svg: string, fallback: number): { width: number; height: number } {
  const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";
  const width = Number(root.match(/\bwidth="([\d.]+)"/)?.[1]);
  const height = Number(root.match(/\bheight="([\d.]+)"/)?.[1]);
  return {
    width: Number.isFinite(width) && width > 0 ? Math.round(width) : fallback,
    height: Number.isFinite(height) && height > 0 ? Math.round(height) : fallback,
  };
}

function downloadSvg(svg: string, filename: string): void {
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadPng(svg: string, fallbackSize: number, filename: string): Promise<boolean> {
  const { width, height } = parseSvgSize(svg, fallbackSize);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return Promise.resolve(false);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        ctx.drawImage(img, 0, 0, width, height);
        const pngUrl = canvas.toDataURL("image/png");
        const anchor = document.createElement("a");
        anchor.href = pngUrl;
        anchor.download = filename;
        anchor.click();
        resolve(true);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    try {
      const base64 = btoa(unescape(encodeURIComponent(svg)));
      img.src = "data:image/svg+xml;base64," + base64;
    } catch {
      resolve(false);
    }
  });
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
  const [posterBackground, setPosterBackground] = useState("#ffd22e");
  const [posterAccent, setPosterAccent] = useState("#111827");
  const [logoSrc, setLogoSrc] = useState("");
  const [logoName, setLogoName] = useState("");
  const [logoSizeRatio, setLogoSizeRatio] = useState(20);
  const [logoPaddingRatio, setLogoPaddingRatio] = useState(28);
  const [logoBackgroundColor, setLogoBackgroundColor] = useState("#FFFFFF");
  const [logoShowPlate, setLogoShowPlate] = useState(true);
  const [message, setMessage] = useState("");
  const [ink, setInk] = useState<string>(ART_INKS[0].value);
  const [iconFill, setIconFill] = useState("#ffd65c");
  const [shuffleNonce, setShuffleNonce] = useState(0);
  const [imageSrc, setImageSrc] = useState("");
  const [imageName, setImageName] = useState("");
  const [pixelDetail, setPixelDetail] = useState<PixelDetail>("medium");
  const [halftoneStrength, setHalftoneStrength] = useState(80);
  const [imageContrast, setImageContrast] = useState(50);
  const [imageInvert, setImageInvert] = useState(false);
  const [sizeInput, setSizeInput] = useState("1024");
  const [sizeError, setSizeError] = useState<string | null>(null);
  const [eyesMatchForeground, setEyesMatchForeground] = useState(true);
  const [artAttempt, setArtAttempt] = useState(0);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const [classicOutput, setClassicOutput] = useState<{ svg: string; modules: number; text: string } | null>(null);
  const [fluidOutput, setFluidOutput] = useState<{ svg: string; modules: number; text: string } | null>(null);
  const [pixelArt, setPixelArt] = useState<QArtResult | null>(null);
  const [halftoneArt, setHalftoneArt] = useState<HalftoneResult | null>(null);
  const [artResult, setArtResult] = useState<GeneratedArt | null>(null);
  const [artGenerating, setArtGenerating] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageJobRef = useRef(0);
  const artControllerRef = useRef<AbortController | null>(null);
  const artCacheRef = useRef<
    Partial<Record<"doodle" | "icons", { key: string; result: GeneratedArt }>>
  >({});
  const imageInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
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
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedData(data);
      setDebouncedMessage(message);
    }, 300);
    return () => clearTimeout(handler);
  }, [data, message]);

  const imageBackground = backgroundColor;
  const normalizedData = normalizeQRText(debouncedData);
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
      fluidEyeStyle,
      fluidRadius,
      foreground,
      gradient,
      margin,
      normalizedData,
      size,
    ],
  );

  const handleLogoUpload = (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/")) {
      setLogoError("Logo file must be an image");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Logo image must be 1 MB or smaller");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setLogoSrc(String(reader.result));
      setLogoName(file.name);
      setLogoError(null);
      setErrorCorrection("H");
    };
    reader.onerror = () => setLogoError("Unable to read logo image");
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/")) {
      setImageError("File must be an image");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError("Image must be 4 MB or smaller");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(String(reader.result));
      setImageName(file.name);
      setImageError(null);
    };
    reader.onerror = () => setImageError("Unable to read image");
    reader.readAsDataURL(file);
  };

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
        setClassicOutput({ svg: result.svg, modules: result.modules, text: qrConfig.data });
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
        setFluidOutput({ svg: result.svg, modules: result.modules, text: fluidConfig.data });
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
        setPixelArt(result);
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
  }, [variant, normalizedData, imageSrc, pixelDetail, imageContrast, imageInvert]);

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
        setHalftoneArt(result);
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
  }, [variant, normalizedData, imageSrc, halftoneStrength, imageContrast, imageInvert]);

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
    const key = `${normalizedData}\u0000${debouncedMessage}\u0000${shuffleNonce}`;
    const cached = artCacheRef.current[variant];
    if (cached && cached.key === key) {
      setArtResult(cached.result);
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
        setArtResult(result);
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
          setError("Drawing cancelled. Press Shuffle to retry.");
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
  }, [variant, normalizedData, debouncedMessage, shuffleNonce]);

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

  const baseOutput: OutputView | null = (() => {
    switch (variant) {
      case "classic":
        return classicOutput
          ? {
              svg: classicOutput.svg,
              scanSvg: classicOutput.svg,
              scanModules: classicOutput.modules + margin * 2,
              displayModules: classicOutput.modules,
              text: classicOutput.text,
              width: size,
              height: size,
            }
          : null;
      case "fluid":
        return fluidOutput
          ? {
              svg: fluidOutput.svg,
              scanSvg: fluidOutput.svg,
              scanModules: fluidOutput.modules + margin * 2,
              displayModules: fluidOutput.modules,
              text: fluidOutput.text,
              width: size,
              height: size,
            }
          : null;
      case "pixel":
        return pixelArt && pixelSvg && pixelArt.text === normalizedData
          ? {
              svg: pixelSvg,
              scanSvg: pixelSvg,
              scanModules: pixelArt.matrix.length + 8,
              displayModules: pixelArt.matrix.length,
              text: pixelArt.text,
              width: size,
              height: size,
            }
          : null;
      case "halftone":
        return halftoneArt && halftoneSvg && halftoneArt.text === normalizedData
          ? {
              svg: halftoneSvg,
              scanSvg: halftoneSvg,
              scanModules: halftoneArt.totalModules,
              displayModules: halftoneArt.moduleCount,
              text: halftoneArt.text,
              width: size,
              height: size,
            }
          : null;
      case "doodle":
      case "icons":
        return artResult && artResult.look === variant && artSvg
          ? {
              svg: artSvg,
              scanSvg: artSvg,
              scanModules: artResult.modules,
              displayModules: artResult.art.size,
              text: artResult.text,
              width: size,
              height: size,
            }
          : null;
    }
  })();

  const output: OutputView | null = (() => {
    if (!baseOutput || !posterEnabled) {
      return baseOutput;
    }
    const wrapped = wrapPoster({
      innerSvg: baseOutput.svg,
      innerModules: baseOutput.scanModules,
      width: size,
      template: posterTemplate,
      title: posterTitle,
      subtitle: posterSubtitle.trim(),
      footer: posterFooter,
      background: posterBackground,
      accent: posterAccent,
    });
    return {
      ...baseOutput,
      svg: wrapped.svg,
      scanSvg: wrapped.svg,
      scanModules: wrapped.scanModules,
      width: wrapped.width,
      height: wrapped.height,
    };
  })();

  const drawing =
    variant === "doodle" || variant === "icons"
      ? artGenerating
      : variant === "pixel" || variant === "halftone"
        ? imageBusy
        : false;

  const scanStatus = useScanGate(
    output?.scanSvg ?? "",
    output?.scanModules ?? 0,
    output?.text ?? "",
    Boolean(output) && !drawing && !error,
  );

  const warnings = useMemo(() => {
    const list: string[] = [];
    const isArt = variant === "doodle" || variant === "icons";
    const usesGradient = (variant === "classic" || variant === "fluid") && Boolean(gradient);
    const colors = usesGradient
      ? [gradient?.from ?? foreground, gradient?.to ?? gradientEnd, effectiveFinderColor]
      : variant === "classic" || variant === "fluid"
        ? [foreground, effectiveFinderColor]
        : isArt
          ? [ink]
          : [foreground];
    const bg =
      isArt
        ? "#ffffff"
        : variant === "classic" || variant === "fluid"
          ? backgroundMode === "colored"
            ? backgroundColor
            : "#ffffff"
          : imageBackground;
    const note = contrastWarning(colors, bg);
    if (note) {
      list.push(note);
    }
    if ((variant === "classic" || variant === "fluid") && margin < 4) {
      list.push("Quiet zone is below 4 modules. Use at least 4 for reliable scanning.");
    }
    if ((variant === "classic" || variant === "fluid") && backgroundMode === "none") {
      list.push("Transparent background is scan-checked on white. Keep it on a light surface.");
    }
    if (variant === "classic" && logoSrc && errorCorrection !== "H") {
      list.push("Logo with error correction below H may fail on some phones.");
    }
    if (variant === "icons" && contrastRatio(ink, iconFill) < 3) {
      list.push("Icon fill is too close to the ink colour; choose a lighter fill.");
    }
    if (posterEnabled && contrastRatio(posterAccent, posterBackground) < 4.5) {
      list.push("Poster text has low contrast against the poster background.");
    }
    return list;
  }, [
    backgroundMode,
    backgroundColor,
    effectiveFinderColor,
    errorCorrection,
    foreground,
    gradient,
    gradientEnd,
    iconFill,
    imageBackground,
    ink,
    logoSrc,
    margin,
    posterAccent,
    posterBackground,
    posterEnabled,
    variant,
  ]);

  const messageTrimmed = message.trim().replace(/ +/g, " ");
  const messageNote =
    messageTrimmed && writable(messageTrimmed) !== messageTrimmed ? "Skipped what the pen can’t write." : "";
  const messagePlaceholder = defaultMessage(normalizeQRText(data), variant === "icons" ? "icons" : "doodle");
  const missingImage = (variant === "pixel" || variant === "halftone") && !imageSrc && !error;
  const exportSlug = (hostOf(normalizedData) || "code").replace(/[^a-z0-9.-]/gi, "").toLowerCase() || "code";
  const exportName = `qr-${variant}${posterEnabled ? "-poster" : ""}-${exportSlug}`;
  const scanFailAdvice =
    variant === "classic"
      ? "choose Square or Rounded dots and Square eyes, or adjust colours, logo, margin or contrast."
      : variant === "fluid"
      ? "adjust colours, margin or contrast."
      : variant === "pixel"
        ? "try higher contrast, another image or a darker foreground."
        : variant === "halftone"
          ? "try lower Photo strength, higher contrast or another image."
          : "try another ink, a lighter fill or press Shuffle.";

  const resetsShapes =
    variant === "classic" && scanStatus === "fail" && (shape !== "rounded" || finderShape !== "square");

  const resetColors = () => {
    if (resetsShapes) {
      setShape("rounded");
      setFinderShape("square");
    }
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
    setPosterBackground("#ffd22e");
    setPosterAccent("#111827");
    setError(null);
  };

  const fieldError = (() => {
    const usesShapes = variant === "classic" || variant === "fluid";
    const candidates: Array<[string, string | null]> = [
      ["Size", sizeError],
      ["Margin", usesShapes ? marginField.error : null],
      ["Gradient angle", usesShapes && paintMode === "linear" ? angleField.error : null],
      ["Custom SVG path", variant === "classic" && shape === "custom" ? pathFieldError : null],
      ["ViewBox", variant === "classic" && shape === "custom" ? viewBoxFieldError : null],
    ];
    const found = candidates.find(([, message]) => message);
    return found ? { label: found[0], message: found[1] as string } : null;
  })();
  const missingImageMessage = `Upload an image to build ${variant === "pixel" ? "Pixel Art" : "Photo Halftone"}`;

  const exportBlockReason = fieldError
    ? `Export is blocked: fix the ${fieldError.label} field.`
    : error
      ? `Export is blocked: ${error}`
      : drawing
        ? "Export unlocks when drawing finishes."
        : !output
          ? missingImage
            ? `${missingImageMessage} before exporting.`
            : "Export unlocks once there is a code."
          : scanStatus === "fail"
            ? "Export is blocked: the scan check failed."
            : scanStatus !== "pass"
              ? "Export unlocks when the scan check finishes."
              : null;
  const canExport = exportBlockReason === null;

  const latestSvgRef = useRef("");
  latestSvgRef.current = output?.svg ?? "";
  useEffect(() => {
    setExportNote(null);
  }, [output?.svg]);

  const handleSvgExport = () => {
    if (!canExport || !output) {
      return;
    }
    downloadSvg(output.svg, `${exportName}.svg`);
    setExportNote("SVG downloaded.");
  };

  const handlePngExport = async () => {
    if (!canExport || !output) {
      return;
    }
    const exported = output.svg;
    const ok = await downloadPng(exported, size, `${exportName}.png`);
    if (latestSvgRef.current === exported) {
      setExportNote(ok ? "PNG downloaded." : "PNG export failed. Try a smaller size.");
    }
  };

  const drawingLabel =
    variant === "doodle" || variant === "icons"
      ? artAttempt
        ? `Drawing… attempt ${artAttempt} of ${ART_ROUNDS}`
        : "Drawing…"
      : "Drawing…";
  const scanMessage = (() => {
    const notes = warnings.map((warning) => ` Warning: ${warning}`).join("");
    if (scanStatus === "pass") {
      return `Scan passed.${notes}`;
    }
    if (scanStatus === "fail") {
      return `Scan check failed: ${scanFailAdvice}${notes}`;
    }
    // "Checking" is transient and stays silent.
    return scanStatus === "checking" ? null : "";
  })();
  const uploadError = variant === "classic" ? logoError : variant === "pixel" || variant === "halftone" ? imageError : null;
  const statusMessage = fieldError
    ? `${fieldError.label}: ${fieldError.message}`
    : drawing
      ? `Drawing ${variant}${artAttempt ? `, attempt ${artAttempt} of ${ART_ROUNDS}` : ""}`
      : error ?? (missingImage ? missingImageMessage : scanMessage);
  // A lingering upload error must not silence later status changes.
  const liveMessage = useAnnouncement(
    uploadError ? [uploadError, statusMessage].filter(Boolean).join(". ") : statusMessage,
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#qr-data">
        Skip to content field
      </a>
      <header className="topbar workspace">
        <div>
          <p className="eyebrow">Workspace / QR Generator</p>
          <h1>QR Shape Studio</h1>
        </div>
      </header>

      <main className="workspace">
        <section className="variant-bar" aria-label="QR variant">
          <fieldset className="field-group">
            <GroupHead title="Variant" help="variant" />
            <div className="variant-grid">
              {VARIANTS.map((option) => (
                <button
                  aria-pressed={variant === option.value}
                  className={variant === option.value ? "shape-card active" : "shape-card"}
                  key={option.value}
                  onClick={() => {
                    if (option.value === variant) {
                      return;
                    }
                    setVariant(option.value);
                    setError(null);
                    setExportNote(null);
                  }}
                  type="button"
                >
                  <span>{option.label}</span>
                  <small>{option.detail}</small>
                </button>
              ))}
            </div>
          </fieldset>
        </section>

        <div className="layout">
          <section className="panel preview-panel" aria-labelledby="preview-heading">
            <div className="section-index">
              <span aria-hidden="true">01</span>
              <h2 id="preview-heading" ref={previewHeadingRef} tabIndex={-1}>
                Preview
              </h2>
            </div>

            <div className="preview-toolbar">
              <div>
                <p className="eyebrow">Live output</p>
                <p className="module-count">
                  {drawing
                    ? drawingLabel
                    : output && output.displayModules
                      ? `${output.displayModules} x ${output.displayModules} modules`
                      : "Waiting for input"}
                </p>
              </div>
              <div className="toolbar-actions">
                {variant === "doodle" || variant === "icons" ? (
                  <>
                    <button
                      ref={shuffleRef}
                      className="primary-button"
                      type="button"
                      aria-disabled={drawing}
                      onClick={() => {
                        if (!drawing) {
                          setShuffleNonce((nonce) => nonce + 1);
                        }
                      }}
                    >
                      <Shuffle size={18} aria-hidden="true" />
                      Shuffle
                    </button>
                    <HelpTip topic="shuffle" />
                    {artGenerating ? (
                      <button
                        ref={cancelButtonRef}
                        className="primary-button"
                        type="button"
                        onClick={() => artControllerRef.current?.abort()}
                      >
                        <X size={18} aria-hidden="true" />
                        Cancel
                      </button>
                    ) : null}
                  </>
                ) : null}
                <button
                  className="primary-button"
                  type="button"
                  aria-disabled={!canExport}
                  aria-describedby={canExport ? undefined : "export-reason"}
                  onClick={handleSvgExport}
                >
                  <Download size={18} aria-hidden="true" />
                  Export SVG
                </button>
                <button
                  className="primary-button"
                  type="button"
                  aria-disabled={!canExport}
                  aria-describedby={canExport ? undefined : "export-reason"}
                  onClick={() => {
                    void handlePngExport();
                  }}
                >
                  <ImagePlus size={18} aria-hidden="true" />
                  Export PNG
                </button>
                <HelpTip topic="export" />
              </div>
            </div>
            <p className="field-note export-reason" id="export-reason">
              {exportBlockReason}
            </p>

            <div
              aria-busy={drawing}
              className={`${backgroundMode === "none" && (variant === "classic" || variant === "fluid") && !posterEnabled ? "preview transparent" : "preview"}${drawing ? " busy" : ""}`}
            >
              {output ? (
                <>
                  {drawing ? <p className="drawing-status">{drawingLabel}</p> : null}
                  <div className="svg-frame">
                    <div
                      className="svg-canvas"
                      role="img"
                      aria-label={`QR code for ${output.text}`}
                      style={{ aspectRatio: `${output.width} / ${output.height}` }}
                      // The wrapper carries the accessible name; the drawing inside would only repeat it.
                      dangerouslySetInnerHTML={{ __html: output.svg.replace("<svg", '<svg aria-hidden="true"') }}
                    />
                  </div>
                </>
              ) : error ? (
                <div className="error-state">
                  {error}
                </div>
              ) : drawing ? (
                <div className="error-state">{drawingLabel}</div>
              ) : missingImage ? (
                <div className="empty-state">
                  <p>Upload an image to build {variant === "pixel" ? "Pixel Art" : "Photo Halftone"}.</p>
                  <button
                    ref={chooseImageRef}
                    className="primary-button"
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <ImagePlus size={18} aria-hidden="true" />
                    Choose image
                  </button>
                </div>
              ) : null}
            </div>

            <div className="scan-report">
              <FieldHead help="scan">
                <span>Scan check</span>
              </FieldHead>
              <div id="scan-status">
                {error && output ? (
                  <p className="scan-badge fail">{error}</p>
                ) : !error && output ? (
                  scanStatus === "pass" ? (
                    <p className="scan-badge pass">Scans ✓</p>
                  ) : scanStatus === "fail" ? (
                    <p className="scan-badge fail">Scan check failed — {scanFailAdvice}</p>
                  ) : scanStatus === "checking" ? (
                    <p className="scan-badge checking">Checking scan…</p>
                  ) : null
                ) : (
                  <p className="scan-badge checking">Nothing to check yet.</p>
                )}
              </div>
              {!error && output && (scanStatus === "fail" || warnings.length > 0) ? (
                <button ref={resetButtonRef} className="secondary-button scan-reset" type="button" onClick={resetColors}>
                  {resetsShapes ? "Reset colours and shapes" : "Reset colours"}
                </button>
              ) : null}
              <p className="field-note export-note" role="status">
                {exportNote}
              </p>
              {warnings.map((warning) => (
                <p className="field-note warning" key={warning}>
                  ⚠️ {warning}
                </p>
              ))}
            </div>

            {baseOutput ? (
              <fieldset className="field-group poster-box">
                <legend>Poster frame</legend>
                <div className="check-line">
                  <label className="check-row">
                    <input
                      id="poster-enabled"
                      type="checkbox"
                      checked={posterEnabled}
                      onChange={(event) => setPosterEnabled(event.target.checked)}
                    />
                    Wrap this QR in a poster
                  </label>
                  <HelpTip topic="poster" />
                </div>
                {posterEnabled ? (
                  <>
                    <fieldset className="field-group">
                      <GroupHead title="Poster template" help="poster-template" />
                      <div className="segmented three">
                        {POSTER_TEMPLATES.map((option) => (
                          <button
                            aria-pressed={posterTemplate === option.value}
                            className={posterTemplate === option.value ? "active" : ""}
                            key={option.value}
                            onClick={() => setPosterTemplate(option.value)}
                            type="button"
                          >
                            <span>{option.label}</span>
                            <small>{option.detail}</small>
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <div className="field-group">
                      <FieldHead help="poster-headline">
                        <label htmlFor="poster-title">Headline</label>
                        <span className="label-count" id="poster-title-count">
                          {posterTitle.length}/40
                        </span>
                      </FieldHead>
                      <input
                        id="poster-title"
                        aria-describedby="poster-title-count"
                        type="text"
                        maxLength={40}
                        value={posterTitle}
                        onChange={(event) => setPosterTitle(event.target.value)}
                      />
                    </div>
                    <div className="field-group">
                      <FieldHead help="poster-subtitle">
                        <label htmlFor="poster-subtitle">Subtitle</label>
                        <span className="label-count" id="poster-subtitle-count">
                          {posterSubtitle.length}/80
                        </span>
                      </FieldHead>
                      <input
                        id="poster-subtitle"
                        aria-describedby="poster-subtitle-count"
                        type="text"
                        maxLength={80}
                        value={posterSubtitle}
                        placeholder="e.g. example.com"
                        onChange={(event) => setPosterSubtitle(event.target.value)}
                      />
                    </div>
                    <div className="field-group">
                      <FieldHead help="poster-footer">
                        <label htmlFor="poster-footer">Footer / call to action</label>
                        <span className="label-count" id="poster-footer-count">
                          {posterFooter.length}/48
                        </span>
                      </FieldHead>
                      <input
                        id="poster-footer"
                        aria-describedby="poster-footer-count"
                        type="text"
                        maxLength={48}
                        value={posterFooter}
                        onChange={(event) => setPosterFooter(event.target.value)}
                      />
                    </div>
                    <fieldset className="field-group">
                      <GroupHead title="Poster colours" help="poster-colors" />
                      <div className="field-row">
                        <ColorField
                          id="poster-background"
                          label="Poster background"
                          value={posterBackground}
                          resetSignal={colorResetSignal}
                          onChange={setPosterBackground}
                        />
                        <ColorField
                          id="poster-accent"
                          label="Text & accent"
                          value={posterAccent}
                          resetSignal={colorResetSignal}
                          onChange={setPosterAccent}
                        />
                      </div>
                    </fieldset>
                    <p className="field-note">
                      Uses the generated QR as-is; the scan gate validates the composed poster before export. Poster
                      width follows the current size.
                    </p>
                  </>
                ) : (
                  <p className="field-note">A QR is ready — wrap it in a poster frame and call to action.</p>
                )}
              </fieldset>
            ) : null}

            <div className="source-block">
              <HelpTip topic="svg-source" />
              <details className="code-drawer">
                <summary>
                  <FileCode2 size={16} aria-hidden="true" />
                  SVG source
                </summary>
                <pre tabIndex={0} role="region" aria-label="SVG source code">
                  {output?.svg ?? ""}
                </pre>
              </details>
            </div>
          </section>

          <form
            className="panel controls"
            aria-labelledby="settings-heading"
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="section-index">
              <span aria-hidden="true">02</span>
              <h2 id="settings-heading">Settings</h2>
            </div>

            <div className="mobile-status" aria-hidden="true">
              {output ? <img alt="" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(output.svg)}`} /> : null}
              <span>
                {drawing
                  ? drawingLabel
                  : fieldError
                    ? `Fix the ${fieldError.label} field`
                    : scanStatus === "pass"
                      ? "Scans ✓"
                      : scanStatus === "fail"
                        ? "Scan check failed"
                        : scanStatus === "checking"
                          ? "Checking scan…"
                          : "Nothing to check yet"}
              </span>
            </div>

            <div className="field-group">
              <FieldHead help="content">
                <label htmlFor="qr-data">Content</label>
              </FieldHead>
              <textarea
                id="qr-data"
                value={data}
                onChange={(event) => setData(event.target.value)}
                rows={4}
                spellCheck={false}
              />
              {normalizedData && normalizedData !== data.trim() ? (
                <p className="field-note">
                  Encodes: <code>{normalizedData}</code>
                </p>
              ) : null}
            </div>

            {variant === "classic" || variant === "fluid" ? (
              <>
                <fieldset className="field-group">
                  <GroupHead title="Error correction" help="ecc" />
                  <div className="segmented four">
                    {ERROR_LEVELS.map((level) => (
                      <button
                        aria-pressed={errorCorrection === level.value}
                        className={errorCorrection === level.value ? "active" : ""}
                        key={level.value}
                        onClick={() => setErrorCorrection(level.value)}
                        type="button"
                      >
                        <span>{level.label}</span>
                        <small>{level.detail}</small>
                      </button>
                    ))}
                  </div>
                </fieldset>

                {variant === "classic" ? (
                  <>
                    <fieldset className="field-group">
                      <GroupHead title="Dot shape" help="dot-shape" />
                      <div className="shape-grid">
                        {DOT_SHAPES.map((option) => (
                          <button
                            aria-pressed={shape === option.value}
                            className={shape === option.value ? "shape-card active" : "shape-card"}
                            key={option.value}
                            onClick={() => setShape(option.value)}
                            type="button"
                          >
                            <span className={`shape-swatch ${option.value}`} aria-hidden="true" />
                            <span>{option.label}</span>
                          </button>
                        ))}
                      </div>
                    </fieldset>

                    <fieldset className="field-group">
                      <GroupHead title="Eye shape (corners)" help="eye-shape" />
                      <div className="shape-grid">
                        {DOT_SHAPES.filter((opt) => opt.value !== "custom").map((option) => (
                          <button
                            aria-pressed={finderShape === option.value}
                            className={finderShape === option.value ? "shape-card active" : "shape-card"}
                            key={option.value}
                            onClick={() => setFinderShape(option.value)}
                            type="button"
                          >
                            <span className={`shape-swatch ${option.value}`} aria-hidden="true" />
                            <span>{option.label}</span>
                          </button>
                        ))}
                      </div>
                    </fieldset>

                    {shape === "custom" ? (
                      <div className="custom-box">
                        <TextualField
                          id="custom-path"
                          label="Custom SVG path"
                          help="custom-path"
                          rows={3}
                          value={customPathInput}
                          error={pathFieldError}
                          onChange={updateCustomPath}
                        />
                        <div className="field-row">
                          <TextualField
                            id="custom-viewbox"
                            label="ViewBox"
                            value={customViewBoxInput}
                            error={viewBoxFieldError}
                            onChange={updateViewBox}
                          />
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <fieldset className="field-group">
                      <GroupHead title="Eye style" help="fluid-eye" />
                      <div className="segmented three">
                        {EYE_STYLES.map((option) => (
                          <button
                            aria-pressed={fluidEyeStyle === option.value}
                            className={fluidEyeStyle === option.value ? "active" : ""}
                            key={option.value}
                            onClick={() => setFluidEyeStyle(option.value)}
                            type="button"
                          >
                            <span>{option.label}</span>
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <SliderField
                      id="fluid-radius"
                      label="Corner roundness"
                      help="fluid-radius"
                      min={0}
                      max={50}
                      value={fluidRadius}
                      suffix="%"
                      onChange={setFluidRadius}
                    />
                  </>
                )}

                <ColorField
                  id="foreground"
                  label="Foreground"
                  help="foreground"
                  value={foreground}
                  resetSignal={colorResetSignal}
                  onChange={setForeground}
                />
                <div className="check-line">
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
                  <HelpTip topic="eyes-match" />
                </div>
                {!eyesMatchForeground ? (
                  <ColorField
                    id="finder-color"
                    label="Eye colour"
                    value={finderColor}
                    resetSignal={colorResetSignal}
                    onChange={setFinderColor}
                  />
                ) : null}

                <fieldset className="field-group">
                  <GroupHead title="Fill style" help="fill-style" />
                  <div className="segmented three">
                    {PAINT_MODES.map((option) => (
                      <button
                        aria-pressed={paintMode === option.value}
                        className={paintMode === option.value ? "active" : ""}
                        key={option.value}
                        onClick={() => setPaintMode(option.value)}
                        type="button"
                      >
                        <span>{option.label}</span>
                        <small>{option.detail}</small>
                      </button>
                    ))}
                  </div>
                </fieldset>

                {paintMode !== "solid" ? (
                  <>
                    <ColorField
                      id="gradient-end"
                      label="Gradient to"
                      help="gradient-end"
                      value={gradientEnd}
                      resetSignal={colorResetSignal}
                      onChange={setGradientEnd}
                    />
                    {paintMode === "linear" ? (
                      <NumberField
                        id="gradient-angle"
                        label="Gradient angle"
                        help="gradient-angle"
                        min={0}
                        max={360}
                        value={angleField.input}
                        error={angleField.error}
                        onChange={angleField.update}
                      />
                    ) : null}
                  </>
                ) : null}

                <div className="field-row">
                  <SizeField
                    id="size"
                    label="Size"
                    help="size"
                    value={sizeInput}
                    error={sizeError}
                    onChange={updateSize}
                  />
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
                </div>

                <fieldset className="field-group">
                  <GroupHead title="Export background" help="background-mode" />
                  <div className="segmented two">
                    <button
                      aria-pressed={backgroundMode === "none"}
                      className={backgroundMode === "none" ? "active" : ""}
                      onClick={() => setBackgroundMode("none")}
                      type="button"
                    >
                      Transparent
                    </button>
                    <button
                      aria-pressed={backgroundMode === "colored"}
                      className={backgroundMode === "colored" ? "active" : ""}
                      onClick={() => setBackgroundMode("colored")}
                      type="button"
                    >
                      Coloured
                    </button>
                  </div>
                </fieldset>

                {backgroundMode === "colored" ? (
                  <ColorField
                    id="background"
                    label="Background"
                    help="background"
                    value={backgroundColor}
                    resetSignal={colorResetSignal}
                    onChange={setBackgroundColor}
                  />
                ) : null}

                {variant === "classic" ? (
                  <fieldset className="field-group logo-fieldset">
                    <GroupHead title="Centre logo" help="logo" />
                    <label className="upload-target" htmlFor="logo-upload">
                      <ImagePlus size={18} aria-hidden="true" />
                      <span id="logo-upload-title">Upload logo</span>
                      <input
                        ref={logoInputRef}
                        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                        aria-labelledby="logo-upload-title"
                        aria-describedby={logoName ? "logo-upload-file" : undefined}
                        id="logo-upload"
                        type="file"
                        onChange={(event) => {
                          handleLogoUpload(event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />
                    </label>
                    {logoName ? (
                      <p className="field-note" id="logo-upload-file">
                        Selected: {logoName}
                      </p>
                    ) : null}
                    {logoError ? <p className="inline-error">{logoError}</p> : null}
                    {logoSrc ? (
                      <div className="logo-controls">
                        <div className="logo-preview">
                          <img alt="" src={logoSrc} />
                        </div>
                        <div className="logo-sliders">
                          <SliderField
                            id="logo-size"
                            label="Logo size"
                            help="logo-size"
                            min={8}
                            max={32}
                            value={logoSizeRatio}
                            suffix="%"
                            onChange={setLogoSizeRatio}
                          />
                          <SliderField
                            id="logo-padding"
                            label="Clear space"
                            help="logo-space"
                            min={0}
                            max={80}
                            value={logoPaddingRatio}
                            suffix="%"
                            onChange={setLogoPaddingRatio}
                          />
                          <div className="check-line">
                            <label className="check-row">
                              <input
                                id="logo-show-plate"
                                type="checkbox"
                                checked={logoShowPlate}
                                onChange={(event) => setLogoShowPlate(event.target.checked)}
                              />
                              Show plate
                            </label>
                            <HelpTip topic="logo-plate" />
                          </div>
                          {logoShowPlate ? (
                            <ColorField
                              id="logo-background"
                              label="Logo plate"
                              value={logoBackgroundColor}
                              resetSignal={colorResetSignal}
                              onChange={setLogoBackgroundColor}
                            />
                          ) : null}
                        </div>
                        <button
                          className="secondary-button"
                          type="button"
                          onClick={() => {
                            setLogoSrc("");
                            setLogoName("");
                            setLogoError(null);
                            logoInputRef.current?.focus();
                          }}
                        >
                          <X size={16} aria-hidden="true" />
                          Remove logo
                        </button>
                      </div>
                    ) : null}
                  </fieldset>
                ) : null}
              </>
            ) : null}

            {variant === "pixel" || variant === "halftone" ? (
              <>
                <fieldset className="field-group">
                  <GroupHead title="Source image" help="source-image" />
                  <label className="upload-target" htmlFor="art-image-upload">
                    <ImagePlus size={18} aria-hidden="true" />
                    <span id="art-image-title">Upload image</span>
                    <input
                      ref={imageInputRef}
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      aria-labelledby="art-image-title"
                      aria-describedby={imageName ? "art-image-file" : undefined}
                      id="art-image-upload"
                      type="file"
                      onChange={(event) => {
                        handleImageUpload(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  {imageName ? (
                    <p className="field-note" id="art-image-file">
                      Selected: {imageName}
                    </p>
                  ) : null}
                  {imageError ? <p className="inline-error">{imageError}</p> : null}
                  {imageSrc ? (
                    <div className="logo-controls">
                      <div className="logo-preview">
                        <img alt="" src={imageSrc} />
                      </div>
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() => {
                          setImageSrc("");
                          setImageName("");
                          setImageError(null);
                          imageInputRef.current?.focus();
                        }}
                      >
                        <X size={16} aria-hidden="true" />
                        Remove image
                      </button>
                    </div>
                  ) : null}
                </fieldset>

                {variant === "pixel" ? (
                  <fieldset className="field-group">
                    <GroupHead title="Detail" help="pixel-detail" />
                    <div className="segmented three">
                      {PIXEL_DETAILS.map((option) => (
                        <button
                          aria-pressed={pixelDetail === option.value}
                          className={pixelDetail === option.value ? "active" : ""}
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
                ) : (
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
                )}

                <SliderField
                  id="image-contrast"
                  label="Image contrast"
                  help="image-contrast"
                  min={0}
                  max={100}
                  value={imageContrast}
                  suffix="%"
                  onChange={setImageContrast}
                />
                <div className="check-line">
                  <label className="check-row">
                    <input
                      id="image-invert"
                      type="checkbox"
                      checked={imageInvert}
                      onChange={(event) => setImageInvert(event.target.checked)}
                    />
                    Invert image
                  </label>
                  <HelpTip topic="image-invert" />
                </div>
                <div className="field-row">
                  <ColorField
                    id="image-foreground"
                    label="Foreground"
                    help="foreground"
                    value={foreground}
                    resetSignal={colorResetSignal}
                    onChange={setForeground}
                  />
                  <ColorField
                    id="image-background"
                    label="Background"
                    help="background"
                    value={backgroundColor}
                    resetSignal={colorResetSignal}
                    onChange={setBackgroundColor}
                  />
                </div>
                <SizeField id="size" label="Size" help="size" value={sizeInput} error={sizeError} onChange={updateSize} />
                <p className="field-note">
                  {variant === "pixel"
                    ? "The image is solved into the QR modules themselves without overlaying pixels on top."
                    : "Each module becomes a 3×3 halftone cell; the centre keeps the data bit and the other cells show the photo."}
                </p>
              </>
            ) : null}

            {variant === "doodle" || variant === "icons" ? (
              <>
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

                <fieldset className="field-group">
                  <GroupHead title="Ink" help="ink" />
                  <div className="ink-grid">
                    {ART_INKS.map((option) => (
                      <button
                        aria-label={option.name}
                        aria-pressed={ink === option.value}
                        className={ink === option.value ? "shape-card active" : "shape-card"}
                        key={option.value}
                        onClick={() => setInk(option.value)}
                        title={option.name}
                        type="button"
                      >
                        <span
                          className="shape-swatch circle"
                          style={{ background: option.value }}
                          aria-hidden="true"
                        />
                        <span>{option.name}</span>
                      </button>
                    ))}
                  </div>
                  <ColorField
                    id="custom-ink"
                    label="Custom ink"
                    value={ink}
                    resetSignal={colorResetSignal}
                    onChange={setInk}
                  />
                </fieldset>

                {variant === "icons" ? (
                  <ColorField
                    id="icon-fill"
                    label="Icon fill"
                    help="icon-fill"
                    value={iconFill}
                    resetSignal={colorResetSignal}
                    onChange={setIconFill}
                  />
                ) : null}

                <SizeField id="size" label="Size" help="size" value={sizeInput} error={sizeError} onChange={updateSize} />

                <p className="field-note">
                  {variant === "doodle"
                    ? "Hand-drawn marker page with doodles and handwriting."
                    : "Tidy grid of bold icons with a tweakable ink and flat fill colour."}{" "}
                  The scan gate verifies the selected ink and fill before export.
                </p>
              </>
            ) : null}
          </form>
        </div>
        <p className="sr-only" role="status">
          {liveMessage}
        </p>
      </main>
    </div>
  );
}

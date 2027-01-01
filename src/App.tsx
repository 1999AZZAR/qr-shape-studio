import { Download, FileCode2, ImagePlus, Shuffle, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  type DotShape,
  type ErrorCorrection,
  type QRBackground,
  generateQRCode,
} from "./core/qr";
import { writable } from "./core/doodle/engine/index.js";
import {
  ART_INKS,
  defaultMessage,
  generateArt,
  normalizeQRText,
  renderArtSvg,
  type GeneratedArt,
} from "./core/doodle/generate";

type Variant = "classic" | "doodle" | "icons";

const VARIANTS: Array<{ value: Variant; label: string; detail: string }> = [
  { value: "classic", label: "Classic", detail: "Shapes & logo" },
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

const CUSTOM_PRESET = {
  path: "M0.5 0 L1 0.5 L0.5 1 L0 0.5 Z",
  viewBox: "0 0 1 1",
};

const MAX_LOGO_BYTES = 1024 * 1024;

function downloadSvg(svg: string): void {
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "qr-shape-studio.svg";
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadPng(svg: string, size: number): void {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, size, size);
    const pngUrl = canvas.toDataURL("image/png");
    const anchor = document.createElement("a");
    anchor.href = pngUrl;
    anchor.download = "qr-shape-studio.png";
    anchor.click();
  };
  const base64 = btoa(unescape(encodeURIComponent(svg)));
  img.src = "data:image/svg+xml;base64," + base64;
}

export function App() {
  const [data, setData] = useState("https://glassgallery.my.id");
  const [variant, setVariant] = useState<Variant>("classic");
  const [message, setMessage] = useState("");
  const [ink, setInk] = useState<string>(ART_INKS[0].value);
  const [shuffleNonce, setShuffleNonce] = useState(0);
  const [artResult, setArtResult] = useState<GeneratedArt | null>(null);
  const [artGenerating, setArtGenerating] = useState(false);
  const [errorCorrection, setErrorCorrection] = useState<ErrorCorrection>("H");
  const [shape, setShape] = useState<DotShape>("rounded");
  const [finderShape, setFinderShape] = useState<DotShape>("square");
  const [foreground, setForeground] = useState("#111827");
  const [finderColor, setFinderColor] = useState("#111827");
  const [backgroundMode, setBackgroundMode] = useState<QRBackground["type"]>("colored");
  const [backgroundColor, setBackgroundColor] = useState("#F8FAFC");
  const [size, setSize] = useState(1024);
  const [margin, setMargin] = useState(4);
  const [customPath, setCustomPath] = useState(CUSTOM_PRESET.path);
  const [customViewBox, setCustomViewBox] = useState(CUSTOM_PRESET.viewBox);
  const [logoSrc, setLogoSrc] = useState("");
  const [logoName, setLogoName] = useState("");
  const [logoSizeRatio, setLogoSizeRatio] = useState(20);
  const [logoPaddingRatio, setLogoPaddingRatio] = useState(28);
  const [logoBackgroundColor, setLogoBackgroundColor] = useState("#FFFFFF");
  const [logoShowPlate, setLogoShowPlate] = useState(true);
  const [svg, setSvg] = useState("");
  const [modules, setModules] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  // Debounce text inputs to prevent stuttering on long inputs
  const [debouncedData, setDebouncedData] = useState(data);
  const [debouncedMessage, setDebouncedMessage] = useState(message);
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedData(data);
      setDebouncedMessage(message);
    }, 300);
    return () => clearTimeout(handler);
  }, [data, message]);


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

  const qrConfig = useMemo(
    () => ({
      data: debouncedData,
      errorCorrection,
      dot: {
        shape,
        finderShape,
        color: foreground,
        finderColor,
        custom:
          shape === "custom"
            ? {
                path: customPath,
                viewBox: customViewBox,
              }
            : undefined,
      },
      export: {
        background:
          backgroundMode === "none"
            ? ({ type: "none" } as const)
            : ({ type: "colored", color: backgroundColor } as const),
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
      customPath,
      customViewBox,
      debouncedData,
      errorCorrection,
      finderColor,
      finderShape,
      foreground,
      logoBackgroundColor,
      logoPaddingRatio,
      logoShowPlate,
      logoSizeRatio,
      logoSrc,
      margin,
      shape,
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
        setSvg(result.svg);
        setModules(result.modules);
        setError(null);
      })
      .catch((unknownError: unknown) => {
        if (cancelled) {
          return;
        }
        setError(unknownError instanceof Error ? unknownError.message : "Unable to generate QR code");
      });

    return () => {
      cancelled = true;
    };
  }, [qrConfig, variant]);

  useEffect(() => {
    if (variant === "classic") {
      return;
    }
    if (!normalizeQRText(debouncedData)) {
      setArtResult(null);
      setArtGenerating(false);
      setError("Paste content and I'll draw it.");
      return;
    }
    const controller = new AbortController();
    setArtGenerating(true);
    setError(null);

    generateArt({
      text: debouncedData,
      message: debouncedMessage,
      look: variant,
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }
        setArtResult(result);
        setArtGenerating(false);
        setError(null);
      })
      .catch((unknownError: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setArtResult(null);
        setArtGenerating(false);
        setError(unknownError instanceof Error ? unknownError.message : "Unable to draw a QR code");
      });

    return () => controller.abort();
  }, [variant, debouncedData, debouncedMessage, shuffleNonce]);

  const artSvg = useMemo(
    () => (artResult ? renderArtSvg(artResult.art, ink, size) : ""),
    [artResult, ink, size],
  );
  const outputSvg = variant === "classic" ? svg : artSvg;
  const outputModules = variant === "classic" ? modules : artResult ? artResult.art.size : 0;
  const drawing = variant !== "classic" && artGenerating;
  const messageTrimmed = message.trim().replace(/ +/g, " ");
  const messageNote =
    messageTrimmed && writable(messageTrimmed) !== messageTrimmed ? "Skipped what the pen can’t write." : "";
  const messagePlaceholder = defaultMessage(normalizeQRText(data), variant === "icons" ? "icons" : "doodle");

  return (
    <main className="app-shell">
      <section className="workspace" aria-labelledby="page-title">
        <header className="topbar">
          <div>
            <p className="eyebrow">Workspace / QR Generator</p>
            <h1 id="page-title">QR Shape Studio</h1>
          </div>
        </header>

        <div className="layout">
          <form className="panel controls" aria-label="QR generator settings">
            <div className="section-index">
              <span>01</span>
              <p>Configuration record</p>
            </div>

            <fieldset className="field-group">
              <legend>Variant</legend>
              <div className="segmented three">
                {VARIANTS.map((option) => (
                  <button
                    aria-pressed={variant === option.value}
                    className={variant === option.value ? "active" : ""}
                    key={option.value}
                    onClick={() => setVariant(option.value)}
                    type="button"
                  >
                    <span>{option.label}</span>
                    <small>{option.detail}</small>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="field-group">
              <label htmlFor="qr-data">Content</label>
              <textarea
                id="qr-data"
                value={data}
                onChange={(event) => setData(event.target.value)}
                rows={4}
                spellCheck={false}
              />
            </div>

            {variant === "classic" ? (
              <>
            <fieldset className="field-group">
              <legend>Error correction</legend>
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

            <fieldset className="field-group">
              <legend>Dot shape</legend>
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
              <legend>Eye shape (corners)</legend>
              <div className="shape-grid">
                {DOT_SHAPES.filter(opt => opt.value !== 'custom').map((option) => (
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
                <div className="field-group">
                  <label htmlFor="custom-path">Custom SVG path</label>
                  <textarea
                    id="custom-path"
                    value={customPath}
                    onChange={(event) => setCustomPath(event.target.value)}
                    rows={3}
                    spellCheck={false}
                  />
                </div>
                <div className="field-row">
                  <div className="field-group">
                    <label htmlFor="custom-viewbox">ViewBox</label>
                    <input
                      id="custom-viewbox"
                      value={customViewBox}
                      onChange={(event) => setCustomViewBox(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="field-row">
              <div className="field-group color-field">
                <label htmlFor="foreground">Foreground</label>
                <input
                  id="foreground"
                  type="color"
                  value={foreground}
                  onChange={(event) => setForeground(event.target.value)}
                />
                <code>{foreground}</code>
              </div>
              <div className="field-group color-field">
                <label htmlFor="finder-color">Eye color</label>
                <input
                  id="finder-color"
                  type="color"
                  value={finderColor}
                  onChange={(event) => setFinderColor(event.target.value)}
                />
                <code>{finderColor}</code>
              </div>
            </div>

            <div className="field-row">
              <div className="field-group">
                <label htmlFor="size">Size</label>
                <input
                  id="size"
                  type="number"
                  min="128"
                  max="4096"
                  step="128"
                  value={size}
                  onChange={(event) => setSize(event.target.valueAsNumber)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="margin">Margin</label>
                <input
                  id="margin"
                  type="number"
                  min="0"
                  max="16"
                  value={margin}
                  onChange={(event) => setMargin(event.target.valueAsNumber)}
                />
              </div>
            </div>

            <fieldset className="field-group">
              <legend>Export background</legend>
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
                  Colored
                </button>
              </div>
            </fieldset>

            {backgroundMode === "colored" ? (
              <div className="field-group color-field">
                <label htmlFor="background">Background</label>
                <input
                  id="background"
                  type="color"
                  value={backgroundColor}
                  onChange={(event) => setBackgroundColor(event.target.value)}
                />
                <code>{backgroundColor}</code>
              </div>
            ) : null}

            <fieldset className="field-group logo-fieldset">
              <legend>Center logo</legend>
              <label className="upload-target" htmlFor="logo-upload">
                <ImagePlus size={18} aria-hidden="true" />
                <span>{logoName || "Upload logo / icon"}</span>
                <input
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  id="logo-upload"
                  type="file"
                  onChange={(event) => handleLogoUpload(event.target.files?.[0])}
                />
              </label>
              {logoError ? (
                <p className="inline-error" role="alert">
                  {logoError}
                </p>
              ) : null}
              {logoSrc ? (
                <div className="logo-controls">
                  <div className="logo-preview">
                    <img alt="" src={logoSrc} />
                  </div>
                  <div className="logo-sliders">
                    <div className="field-group">
                      <label htmlFor="logo-size">Logo size</label>
                      <input
                        id="logo-size"
                        max="32"
                        min="8"
                        type="range"
                        value={logoSizeRatio}
                        onChange={(event) => setLogoSizeRatio(event.target.valueAsNumber)}
                      />
                      <code>{logoSizeRatio}%</code>
                    </div>
                    <div className="field-group">
                      <label htmlFor="logo-padding">Clear space</label>
                      <input
                        id="logo-padding"
                        max="80"
                        min="0"
                        type="range"
                        value={logoPaddingRatio}
                        onChange={(event) => setLogoPaddingRatio(event.target.valueAsNumber)}
                      />
                      <code>{logoPaddingRatio}%</code>
                    </div>
                    <div className="field-row">
                      <div className="field-group" style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                        <input
                          id="logo-show-plate"
                          type="checkbox"
                          checked={logoShowPlate}
                          onChange={(event) => setLogoShowPlate(event.target.checked)}
                        />
                        <label htmlFor="logo-show-plate" style={{ margin: 0 }}>Show plate</label>
                      </div>
                    </div>
                    {logoShowPlate && (
                      <div className="field-group color-field">
                        <label htmlFor="logo-background">Logo plate</label>
                        <input
                          id="logo-background"
                          type="color"
                          value={logoBackgroundColor}
                          onChange={(event) => setLogoBackgroundColor(event.target.value)}
                        />
                        <code>{logoBackgroundColor}</code>
                      </div>
                    )}
                  </div>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => {
                      setLogoSrc("");
                      setLogoName("");
                      setLogoError(null);
                    }}
                  >
                    <X size={16} aria-hidden="true" />
                    Remove logo
                  </button>
                </div>
              ) : null}
            </fieldset>
              </>
            ) : (
              <>
                <div className="field-group">
                  <label htmlFor="qr-message">Message on the code</label>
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
                  {messageNote ? (
                    <p className="field-note" role="status">
                      {messageNote}
                    </p>
                  ) : null}
                </div>

                <fieldset className="field-group">
                  <legend>Ink</legend>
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
                </fieldset>

                <div className="field-group">
                  <label htmlFor="size">Size</label>
                  <input
                    id="size"
                    type="number"
                    min="128"
                    max="4096"
                    step="128"
                    value={size}
                    onChange={(event) => setSize(event.target.valueAsNumber)}
                  />
                </div>

                <p className="field-note">
                  {variant === "doodle"
                    ? "Hand-drawn marker page with doodles and handwriting."
                    : "Tidy grid of bold icons with flat colour."}{" "}
                  Every drawing is checked to scan in all five inks.
                </p>
              </>
            )}
          </form>

          <section className="panel preview-panel" aria-label="QR code preview">
            <div className="section-index">
              <span>02</span>
              <p>Output specimen</p>
            </div>

            <div className="preview-toolbar">
              <div>
                <p className="eyebrow">Live Preview</p>
                <h2>{drawing ? "Drawing…" : outputModules ? `${outputModules} x ${outputModules} modules` : "Waiting for input"}</h2>
              </div>
              <div className="toolbar-actions">
                {variant !== "classic" ? (
                  <button
                    className="primary-button"
                    type="button"
                    disabled={drawing}
                    onClick={() => setShuffleNonce((nonce) => nonce + 1)}
                  >
                    <Shuffle size={18} aria-hidden="true" />
                    Shuffle
                  </button>
                ) : null}
                <button
                  className="primary-button"
                  type="button"
                  disabled={!outputSvg || !!error || drawing}
                  onClick={() => downloadSvg(outputSvg)}
                >
                  <Download size={18} aria-hidden="true" />
                  Export SVG
                </button>
                <button
                  className="primary-button"
                  type="button"
                  disabled={!outputSvg || !!error || drawing}
                  onClick={() => downloadPng(outputSvg, size)}
                >
                  <ImagePlus size={18} aria-hidden="true" />
                  Export PNG
                </button>
              </div>
            </div>

            <div
              aria-busy={drawing}
              className={`${backgroundMode === "none" && variant === "classic" ? "preview transparent" : "preview"}${drawing ? " busy" : ""}`}
            >
              {error ? (
                <div className="error-state" role="alert">
                  {error}
                </div>
              ) : outputSvg ? (
                <>
                  {drawing ? (
                    <p className="drawing-status" role="status">
                      Drawing…
                    </p>
                  ) : null}
                  <div className="svg-frame" dangerouslySetInnerHTML={{ __html: outputSvg }} />
                </>
              ) : drawing ? (
                <div className="error-state" role="status">
                  Drawing…
                </div>
              ) : null}
            </div>

            <details className="code-drawer">
              <summary>
                <FileCode2 size={16} aria-hidden="true" />
                SVG source
              </summary>
              <pre>{outputSvg}</pre>
            </details>
          </section>
        </div>
      </section>
    </main>
  );
}

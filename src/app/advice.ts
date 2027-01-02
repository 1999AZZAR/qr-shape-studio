import type { DotShape, ErrorCorrection } from "../core/qr";
import { contrastRatio } from "../core/scan/contrast";

export type Variant = "classic" | "fluid" | "pixel" | "halftone" | "doodle" | "icons" | "blocks" | "topography";
export type FixKind = "colors" | "poster-colors" | "margin" | "ecc" | "logo-size" | "shapes";

export interface ScanContext {
  variant: Variant;
  contrastNote: string | null;
  ink: string;
  iconFill: string;
  posterContrastLow: boolean;
  margin: number;
  hasLogo: boolean;
  logoSizeRatio: number;
  errorCorrection: ErrorCorrection;
  shape: DotShape;
  finderShape: DotShape;
}

export interface Advice {
  message: string;
  fix?: { kind: FixKind; label: string };
}

const GENERIC: Record<Variant, string> = {
  classic: "Try a smaller logo, shorter content or stronger colours.",
  fluid: "Lower the corner roundness or shorten the content.",
  pixel: "Try higher image contrast, another image or a darker code colour.",
  halftone: "Lower the photo strength, raise contrast or try another image.",
  doodle: "Press Shuffle or try another ink.",
  icons: "Try another ink or a lighter fill, or press Shuffle.",
  blocks: "Try another palette, lower error correction or shorter content.",
  topography: "Press Shuffle or choose a darker ink and lighter paper.",
};

/** The likeliest cause of a scan failure first, with one change that addresses it and is not already in place. */
export function scanAdvice(context: ScanContext): Advice {
  const { variant, shape, finderShape } = context;
  const modules = variant === "classic" || variant === "fluid" || variant === "blocks";
  if (context.contrastNote) {
    return { message: context.contrastNote, fix: { kind: "colors", label: "Restore readable colours" } };
  }
  if (variant === "icons" && contrastRatio(context.ink, context.iconFill) < 3) {
    return { message: "Icon fill is too close to the ink colour.", fix: { kind: "colors", label: "Restore readable colours" } };
  }
  if (modules && context.margin < 4) {
    return { message: "The quiet zone is below 4 modules.", fix: { kind: "margin", label: "Set margin to 4" } };
  }
  if (variant === "classic" && context.hasLogo) {
    if (context.errorCorrection !== "H") {
      return { message: "The logo needs error correction H.", fix: { kind: "ecc", label: "Use error correction H" } };
    }
    if (context.logoSizeRatio > 20) {
      return { message: "The logo covers too much of the code.", fix: { kind: "logo-size", label: "Set logo size to 20%" } };
    }
  }
  const plainDots = shape === "square" || shape === "rounded";
  if (variant === "classic" && (!plainDots || finderShape !== "square")) {
    return {
      message: "Use Square or Rounded dots and Square eyes.",
      fix: { kind: "shapes", label: "Use rounded dots and square eyes" },
    };
  }
  return { message: GENERIC[variant] };
}

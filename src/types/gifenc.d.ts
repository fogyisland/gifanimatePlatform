declare module 'gifenc' {
  export interface GifencOptions {
    initialCapacity?: number;
    auto?: boolean;
  }
  export interface GifFrameOptions {
    palette?: number[][];
    delay?: number;
    repeat?: number;
    transparent?: boolean;
    transparentIndex?: number;
    dispose?: number;
    first?: boolean;
    colorDepth?: number;
  }
  export interface GifStream {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: GifFrameOptions): void;
    finish(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
    reset(): void;
    writeHeader(): void;
  }
  export function GIFEncoder(opts?: GifencOptions): GifStream;
  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    opts?: {
      format?: 'rgb565' | 'rgb444' | 'rgba4444';
      oneBitAlpha?: boolean | number;
      clearAlpha?: boolean;
      clearAlphaThreshold?: number;
      clearAlphaColor?: number;
    }
  ): number[][];
  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: number[][],
    format?: 'rgb565' | 'rgb444' | 'rgba4444'
  ): Uint8Array;
  export function prequantize(rgba: Uint8Array, opts?: Record<string, unknown>): void;
  export function nearestColorIndex(palette: number[][], pixel: number[]): number;
  export function nearestColor(palette: number[][], pixel: number[]): number[];
  export default {
    GIFEncoder,
    quantize,
    applyPalette,
    prequantize,
    nearestColorIndex,
    nearestColor,
  };
}

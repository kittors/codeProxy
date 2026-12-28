/**
 * The canvas the media test dialogs share: the image and video generation consoles
 * and the model catalog probe. It keeps a fixed size and fits every result inside
 * it, so no dialog is reshaped by what comes back.
 */
export { ImageResultCanvas } from "./ImageResultCanvas";
export type { CanvasImage } from "./ImageResultCanvas";
export { VideoResultCanvas } from "./VideoResultCanvas";
export type { CanvasState } from "./StageFrame";
export { useElapsedLabel } from "./useElapsedLabel";

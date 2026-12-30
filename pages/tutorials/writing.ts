/** 往正文里插东西、收图片。和界面无关的部分放在这里，好单独测。 */

/** 在光标处换上一段字，撤销键照样管用。select 是插进去以后要选中的那几个字，没有就停在末尾。 */
export function insertText(field: HTMLTextAreaElement, text: string, select?: string) {
  field.focus();
  const start = field.selectionStart;
  // execCommand 虽然老，却是唯一能留住撤销记录的写法；不认的浏览器退回直接改值。
  if (!document.execCommand?.("insertText", false, text)) {
    field.setRangeText(text, field.selectionStart, field.selectionEnd, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const at = select ? text.indexOf(select) : -1;
  if (at >= 0) field.setSelectionRange(start + at, start + at + select!.length);
}

/** 单独成段的东西：前面空一行，后面空一行，已经空着的不再加。 */
export function asBlock(value: string, start: number, end: number, block: string): string {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const tail = after === "" || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  return `${lead}${block}${tail}`;
}

/** 选中的几个字两边加上记号；没选就放一个占位的词进去。 */
export const wrapped = (selected: string, mark: string, placeholder: string) =>
  `${mark}${selected || placeholder}${mark}`;

const ACCEPTED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const LONGEST = 1600;

export const imagesIn = (files: FileList | readonly File[] | null | undefined): File[] =>
  [...(files ?? [])].filter((file) => file.type.startsWith("image/"));

/**
 * 截图常常有好几 MB：缩到够看清的大小再转成 WebP。动图一缩就不动了，原样传；压了反而更大的也用原图。
 */
export async function shrinkImage(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const smaller = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.88));
  if (smaller?.type === "image/webp" && (smaller.size < file.size || !ACCEPTED.has(file.type))) return smaller;
  return file;
}

/** 图片说明先用文件名，去掉扩展名和 Markdown 里有意义的符号。截图软件起的那种名字没有意思，换成一句提示。 */
export function captionOf(name: string, fallback: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[[\]()]/g, " ").trim();
  return !base || /^(image|img|screenshot|screen shot|截屏|截图|屏幕截图|clipboard)/i.test(base) ? fallback : base;
}

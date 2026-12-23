/** Shrinks a photo and turns it into a JPEG. The browser applies the camera's rotation. */
export async function shrinkPhoto(file: Blob, longSide: number, quality: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("That picture couldn't be opened. Try a JPEG or PNG, or take a new photo.");
    });
    const scale = Math.min(1, longSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (!blob) throw new Error("That picture couldn't be prepared. Try a smaller one.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const dishPhoto = (file: Blob) => shrinkPhoto(file, 1600, 0.8);
export const bookPage = (file: Blob) => shrinkPhoto(file, 2200, 0.85);

export async function toBase64(blob: Blob): Promise<string> {
  const url = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
  return url.slice(url.indexOf(",") + 1);
}

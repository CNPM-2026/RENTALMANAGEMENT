const IMAGE_DIMENSIONS = [1920, 1600, 1280, 1024, 800];
const IMAGE_QUALITIES = [0.85, 0.7, 0.55, 0.4];
const MAX_POST_IMAGES_BYTES = 7 * 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function canvasToWebp(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Không thể tối ưu ảnh đã chọn."));
      }
    }, "image/webp", quality);
  });
}

async function compressImage(file: File, maxBytes: number): Promise<File> {
  if (file.size <= maxBytes) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`Không đọc được ảnh "${file.name}". Vui lòng chọn ảnh JPEG, PNG hoặc WebP.`);
  }
  try {
    for (const maxDimension of IMAGE_DIMENSIONS) {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Trình duyệt không thể xử lý ảnh.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of IMAGE_QUALITIES) {
        const blob = await canvasToWebp(canvas, quality);
        if (blob.size <= maxBytes) {
          const baseName = file.name.replace(/\.[^.]+$/, "");
          return new File([blob], `${baseName}.webp`, {
            type: "image/webp",
            lastModified: file.lastModified,
          });
        }
      }
    }
  } finally {
    bitmap.close();
  }

  throw new Error(`Không thể giảm dung lượng "${file.name}" đủ nhỏ. Vui lòng chọn ảnh khác.`);
}

export async function preparePostImages(files: File[]): Promise<File[]> {
  if (files.length === 0) return [];

  const maxBytesPerImage = Math.min(
    MAX_IMAGE_BYTES,
    Math.floor(MAX_POST_IMAGES_BYTES / files.length),
  );
  const preparedFiles: File[] = [];

  for (const file of files) {
    preparedFiles.push(await compressImage(file, maxBytesPerImage));
  }

  return preparedFiles;
}

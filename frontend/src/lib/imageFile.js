export function imageFileDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)) return reject(new Error('Selecciona una imagen JPG, PNG, WebP o AVIF'));
    if (file.size > 5 * 1024 * 1024) return reject(new Error('La imagen no puede superar 5 MB'));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada'));
    reader.readAsDataURL(file);
  });
}

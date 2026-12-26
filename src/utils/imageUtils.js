const MAX_LOGO_BYTES = 1024 * 1024;

/** Reads a logo as a data URL. PNG and JPEG are the formats the PDF can hold. */
export const readLogo = (file) => new Promise((resolve, reject) => {
  if (!['image/png', 'image/jpeg'].includes(file.type)) {
    reject(new Error('Choose a PNG or JPEG image'));
  } else if (file.size > MAX_LOGO_BYTES) {
    reject(new Error('Choose an image smaller than 1 MB'));
  } else {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('This image could not be read'));
    reader.readAsDataURL(file);
  }
});

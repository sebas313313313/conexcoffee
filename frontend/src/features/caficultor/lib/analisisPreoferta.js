export const tiposAnalisis = { fisico: 'Análisis físico', sensorial: 'Análisis sensorial' };

async function readAnalysis(file, label) {
  if (file.size > 3 * 1024 * 1024 || !/\.(pdf|jpe?g|png)$/i.test(file.name) || file.name.length > 200) {
    throw new Error(`${label}: selecciona un PDF, JPG o PNG de hasta 3 MB.`);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ nombre: file.name, base64: reader.result.split(',')[1] });
    reader.onerror = () => reject(new Error(`No se pudo leer el archivo de ${label.toLowerCase()}.`));
    reader.readAsDataURL(file);
  });
}

export async function readAnalysisFiles(form) {
  const files = Object.entries(tiposAnalisis).flatMap(([tipo, label]) => {
    const file = form.get(tipo);
    return file?.name ? [readAnalysis(file, label).then((result) => [tipo, result])] : [];
  });
  return Object.fromEntries(await Promise.all(files));
}

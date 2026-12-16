const urlImagen=value=>typeof value==='string' && (/^https?:\/\//i.test(value)||/^\/(?!\/)/.test(value))?value:null;
const etiquetas={almacenamiento:'Almacenamiento del café',finca:'Finca y beneficiadero',humedad_evidencia:'Medición de humedad',sacos:'Sacos de café'};

export function galeriaTrazabilidad(ficha) {
  const imagenes=[],vistas=new Set();
  const add=(url,label,portada=false)=>{
    const src=urlImagen(url);
    if(!src||vistas.has(src))return;
    vistas.add(src);imagenes.push({url:src,label,portada});
  };
  add(ficha.foto_portada_url,`Portada de ${ficha.nombre_finca||'la finca'}`,true);
  if(Array.isArray(ficha.imagenes_finca))ficha.imagenes_finca.forEach((url,index)=>add(url,`Finca · Imagen ${index+1}`));
  if(Array.isArray(ficha.imagenes_cafe))ficha.imagenes_cafe.forEach((foto,index)=>{
    if(typeof foto==='string')add(foto,`Café · Imagen ${index+1}`);
    else if(foto && typeof foto==='object')add(foto.url,etiquetas[foto.tipo]||`Café · Imagen ${index+1}`);
  });
  return imagenes;
}

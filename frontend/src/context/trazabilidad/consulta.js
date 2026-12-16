export const esTokenTrazabilidad=token=>typeof token==='string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token);

export async function consultarTrazabilidad(client,token,rol,signal) {
  const path=encodeURIComponent(token);
  const options={signal,strictResponse:true};
  const privado=rol==='tecnico'||rol==='laboratorio';
  const [publico,operacion]=await Promise.allSettled([
    client.get(`/trazabilidad-escaneos/ficha/${path}`,options),
    privado ? client.get(`/trazabilidad-escaneos/flujo/${path}`,options) : Promise.resolve(null),
  ]);
  const ficha=publico.status==='fulfilled'?publico.value.data:null;
  const flujo=operacion.status==='fulfilled'?operacion.value?.data??null:null;
  const errorPublico=publico.status==='rejected'?publico.reason:null;
  const falloPrivado=operacion.status==='rejected'?operacion.reason:null;
  // La falta de permiso para operar no impide consultar el origen público del café.
  const errorFlujo=falloPrivado && ![401,403,404].includes(falloPrivado.response?.status)?falloPrivado:null;
  const error=errorPublico?.response?.status===404 && flujo?null:errorPublico;
  return {ficha,flujo,error,errorFlujo};
}

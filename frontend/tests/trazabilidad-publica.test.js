import test from 'node:test';
import assert from 'node:assert/strict';
import {consultarTrazabilidad,esTokenTrazabilidad} from '../src/context/trazabilidad/consulta.js';
const token='11111111-1111-4111-8111-111111111111';
const ficha={serial:'PX-saco',numero_saco_consecutivo:1};
const failure=status=>Object.assign(new Error('No disponible'),{response:{status}});

test('la entrada de la página acepta el UUID real de cinco grupos y rechaza el formato incompleto que antes aceptaba',()=>{
  assert.equal(esTokenTrazabilidad('60e5eb92-ddb2-4f4b-bf7c-daa2575f6af5'),true);
  assert.equal(esTokenTrazabilidad(token),true);
  for(const invalid of ['60e5eb92-ddb2-4f4b-daa2575f6af5','',null,undefined,'otro-codigo'])assert.equal(esTokenTrazabilidad(invalid),false);
});

test('un técnico o laboratorio sin permiso operativo sigue viendo la ficha pública',async()=>{
  for(const rol of ['tecnico','laboratorio'])for(const status of [401,403,404]) {
    const client={get:async(path,options)=>{
      assert.equal(options.strictResponse,true);
      if(path.includes('/flujo/'))throw failure(status);
      return {data:ficha};
    }};
    const result=await consultarTrazabilidad(client,token,rol);
    assert.equal(result.ficha,ficha);assert.equal(result.flujo,null);assert.equal(result.error,null);assert.equal(result.errorFlujo,null);
  }
});
test('visitantes, compradores y empresas consultan solo la ficha pública',async()=>{
  for(const rol of [null,'comprador','empresa']) {
    const paths=[];
    const result=await consultarTrazabilidad({get:async path=>{paths.push(path);return {data:ficha};}},token,rol);
    assert.equal(result.ficha,ficha);assert.deepEqual(paths,[`/trazabilidad-escaneos/ficha/${token}`]);
  }
});
test('el técnico conserva su flujo para vincular un precinto que todavía no tiene ficha',async()=>{
  const flujo={estado:'EN_CUSTODIA_TECNICO'};
  const result=await consultarTrazabilidad({get:async path=>{
    if(path.includes('/ficha/'))throw failure(404);
    return {data:flujo};
  }},token,'tecnico');
  assert.equal(result.flujo,flujo);assert.equal(result.ficha,null);assert.equal(result.error,null);
});
test('muestras vinculadas muestran tanto la ficha como las acciones autorizadas',async()=>{
  const flujo={estado:'VINCULADO_A_MUESTRA'};
  const result=await consultarTrazabilidad({get:async path=>({data:path.includes('/ficha/')?ficha:flujo})},token,'laboratorio');
  assert.equal(result.ficha,ficha);assert.equal(result.flujo,flujo);
});
test('un QR inexistente conserva el 404 y una avería privada no oculta una ficha válida',async()=>{
  const missing=await consultarTrazabilidad({get:async()=>{throw failure(404);}},token,'tecnico');
  assert.equal(missing.error.response.status,404);assert.equal(missing.ficha,null);
  const privateFailure=await consultarTrazabilidad({get:async path=>{
    if(path.includes('/flujo/'))throw failure(500);return {data:ficha};
  }},token,'tecnico');
  assert.equal(privateFailure.ficha,ficha);assert.equal(privateFailure.error,null);assert.equal(privateFailure.errorFlujo.response.status,500);
});
test('propaga la señal de cancelación y mantiene visibles los fallos públicos del servidor',async()=>{
  const controller=new AbortController();
  const result=await consultarTrazabilidad({get:async(_path,options)=>{
    assert.equal(options.signal,controller.signal);throw failure(500);
  }},token,null,controller.signal);
  assert.equal(result.error.response.status,500);
});

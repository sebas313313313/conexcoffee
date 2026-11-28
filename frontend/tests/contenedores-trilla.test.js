import test from 'node:test';
import assert from 'node:assert/strict';
import {empresaData,selectEmpresaData} from '../src/context/empresa/data.js';
import {laboratorioData,selectLaboratorioData} from '../src/context/laboratorio/data.js';
import {mapContenedor} from '../src/context/mappers.js';

const empty=(definition)=>Object.fromEntries(Object.keys(definition.endpoints).map(key=>[key,[]]));
test('la trilla sola no permite cargar café sin un pedido de comprador',()=>{
  const pre={id:'p',estado:'CONTRATADA',cantidad_kg:1000};
  for(const [state,assigned,expected] of [['en_evaluacion',false,false],['aprobado',false,false],['en_trilla',false,false],['consolidado',true,false],['consolidado',false,false]]){
    const result=selectEmpresaData({...empty(empresaData),rawPreofertas:[pre],rawTrillas:[{oferta_id:'p',estado:state,excelso_kg:800,contenedor_id:assigned?'container':null}]});
    assert.equal(result.ofertas[0].esAsignableContenedor,expected);
    assert.equal(result.ofertas[0].pesoTrilladoKg,800);
  }
});
test('las compras por sacos conservan pedido y destino sin cargar el lote completo',()=>{
  const state=selectEmpresaData({...empty(empresaData),rawComprasOfertas:[{id:'pedido',preoferta_id:'pre',codigo_preoferta:'PRE',
    pais_destino:'Alemania',puerto_destino:'Hamburgo',cantidad_unidades:2,total_kilos:140,estado:'PENDIENTE_ANTICIPO_30',estado_trilla:'consolidado'}]});
  assert.equal(state.comprasOfertas[0].id,'pedido');
  assert.equal(state.comprasOfertas[0].pesoTrilladoKg,140);
  assert.equal(state.comprasOfertas[0].esAsignableContenedor,true);
  assert.equal(state.comprasOfertas[0].puerto_destino,'Hamburgo');
});
test('el contenedor usa los kilos de excelso del servidor y no incluye ofertas ajenas',()=>{
  const result=mapContenedor({id:'c',estado:'ABIERTO_RECOLECCION',publicado:false,kilos_carga:800,kilos_reservados:100,
    capacidad_total_kg:1000,fecha_estimada_arribo:'2027-01-20',ofertas_asignadas:[{id:'p',peso_kg:800}]},
  {preofertas:[{id:'p',cantidad_kg:1000},{id:'otra',cantidad_kg:900}]});
  assert.equal(result.cantidad_cafe_kg,800);
  assert.equal(result.kgDisponibles,200);
  assert.equal(result.estado,'Oculto');
  assert.equal(result.variedades.length,1);
  assert.equal(result.variedades[0].peso_kg,800);
  assert.equal(result.fecha_entrega_estimada,'2027-01-20');
});
test('el laboratorio recibe la segunda evaluación pendiente sin duplicar las ya informadas',()=>{
  const result=selectLaboratorioData({...empty(laboratorioData),rawTrillasLab:[
    {trilla_id:'t1',estado:'en_evaluacion',informe_id:null},
    {trilla_id:'t2',estado:'rechazado',informe_id:'e'},
  ]});
  assert.deepEqual(result.trillasPendientes.map(t=>t.trilla_id),['t1']);
});

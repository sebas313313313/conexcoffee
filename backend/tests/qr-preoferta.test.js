import test from 'node:test';
import assert from 'node:assert/strict';
import { validarPesos } from '../modules/inventario_precintos_qr/services/prepararQrPreoferta.js';
import { MuestrasPrecintoService } from '../modules/inventario_precintos_qr/services/MuestrasPrecintoService.js';

test('pesos individuales: conserva valores válidos y rechaza entradas ambiguas o fuera de rango', () => {
  assert.deepEqual(validarPesos([0.01, 70, 999.99]), [0.01, 70, 999.99]);
  for (const invalid of [[], [0], [-1], [1000], [70.001], ['70'], [null], [NaN], Array(501).fill(70)]) {
    assert.throws(() => validarPesos(invalid));
  }
});
test('una muestra solo sirve para su preoferta y destino, antes de registrar la inspección', () => {
  const service = new MuestrasPrecintoService();
  const qr = { tipo_precinto: 'MUESTRA', estado: 'VINCULADO_A_MUESTRA', muestra_preoferta_id: 'preoferta', muestra_destino: 'LABORATORIO' };
  assert.doesNotThrow(() => service.validarVinculada(qr, 'preoferta', 'LABORATORIO'));
  assert.throws(() => service.validarVinculada(qr, 'otra', 'LABORATORIO'));
  assert.throws(() => service.validarVinculada(qr, 'preoferta', 'COMERCIAL'));
  assert.throws(() => service.validarVinculada({ ...qr, inspeccion_muestra_id: 'acta' }, 'preoferta', 'LABORATORIO'));
});

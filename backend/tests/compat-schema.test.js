import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureCompatibilitySchema } from '../config/ensureCompatibilitySchema.js';

test('preparar el esquema no borra ni modifica registros existentes y no ejecuta el reinicio de QR', async () => {
  const statements=[];
  const db={
    query:async(sql,options={})=>{
      statements.push(sql);
      if(sql.includes('to_regclass'))return [[{existe:true}]];
      return [[]];
    },
    transaction:async callback=>callback({}),
    getDatabaseName:()=> 'compat-prueba',
  };
  await ensureCompatibilitySchema(db);
  await ensureCompatibilitySchema(db);
  assert.ok(statements.some(sql=>sql.includes('certificacion_pdf_nombre')));
  assert.ok(statements.some(sql=>sql.includes('tipo_secado')));
  for(const sql of statements){
    assert.doesNotMatch(sql, /(?:^|;)\s*(?:UPDATE\s|DELETE\s+FROM|TRUNCATE\s|DROP\s+TABLE)/i);
    assert.doesNotMatch(sql,/INSERT INTO logistica\.migraciones_qr/);
  }
});

test('un error de permisos en la migración se propaga al arranque, sin fingir que el esquema quedó listo', async () => {
  const db={
    query:async(sql)=>{
      if(sql.includes('to_regclass'))return [[{existe:true}]];
      if(sql.startsWith('ALTER TABLE'))throw new Error('permiso de migración requerido');
      return [[]];
    },
    transaction:async callback=>callback({}),
    getDatabaseName:()=> 'compat-prueba',
  };
  await assert.rejects(ensureCompatibilitySchema(db),/permiso de migración/);
});

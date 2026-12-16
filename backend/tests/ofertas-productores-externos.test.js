import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { sequelize } from '../config/database.js';
import Caficultor from '../modules/caficultores/Caficultor.js';
import EmpresaExportadora from '../modules/empresas_exportadoras/EmpresaExportadora.js';
import OfertasExternasRepository from '../modules/ofertas_productores_externos/OfertasExternasRepository.js';
import OfertasExternasService from '../modules/ofertas_productores_externos/OfertasExternasService.js';
import PreofertaRepository from '../modules/preofertas/repository/PreofertaRepository.js';
import UsuarioSistema from '../modules/usuarios_sistema/UsuarioSistema.js';
import { migrationSql as storagePhotosMigration } from '../scripts/migrate-imagenes-ofertas-externas.js';

test('una oferta externa se publica, expira o vincula al productor sin crear finca ni lote', {
  skip: process.env.TEST_OFERTAS_EXTERNAS_DB !== '1',
}, async () => {
  const rollback = new Error('Descartar los datos de la prueba');
  const messages = [];
  const repository = new OfertasExternasRepository();
  const storage = { decode: value => Buffer.from(value), save: async (_buffer, category) => ({ url: `/api/imagenes/${category}-${randomUUID()}.webp` }), cleanup: async () => {} };
  const service = new OfertasExternasService(repository, async (...email) => { messages.push(email); }, async () => {}, storage);
  const tokenFromLastEmail = () => messages.at(-1)[3].split('#')[1];
  const suffix = randomUUID();
  const correo = `prueba-${suffix}@example.com`;
  const offer = {
    nombres: 'Prueba', apellidos: 'Caficultura', correo_electronico: correo,
    telefono_movil: '3001234567', departamento: 'Cauca', municipio: 'Piendamó',
    variedad: 'Castillo', proceso: 'LAVADO', cantidad_sacos: 10,
    peso_total_kg: 600, precio_kg_cop: 17000, condiciones_version: '2026-11-11',
    imagenes_almacenamiento: ['fixture-foto-1','fixture-foto-2','fixture-foto-3'],
  };

  try {
    await assert.rejects(sequelize.transaction({ logging: false }, async (outer) => {
      const options = { transaction: outer, logging: false };
      await sequelize.query(storagePhotosMigration, options);
      repository.transaction = (work) => sequelize.transaction(options, work);
      const { empresa, list, invitation } = repository;
      const preofertas = new PreofertaRepository();
      repository.empresa = (id, tx = outer) => empresa.call(repository, id, tx);
      repository.list = (id, offset, tx = outer) => list.call(repository, id, offset, tx);
      repository.invitation = (hash, tx = outer) => invitation.call(repository, hash, tx);
      async function createCompany(label, index) {
        const user = await UsuarioSistema.create({ correo_electronico: `${label}-${suffix}@example.com`,
          hash_contrasena: 'solo-para-la-prueba', rol_principal: 'EMPRESA_EXPORTADORA' }, options);
        const company = await EmpresaExportadora.create({ usuario_id: user.id, razon_social: `Empresa ${label}`,
          nit: `${index}${Date.now()}`, representante_legal: 'Prueba', telefono_contacto: '3001234567',
          direccion: 'Dirección de prueba' }, options);
        return { company, user };
      }
      const a = await createCompany('primera', 1);
      const b = await createCompany('segunda', 2);
      const findUser = () => UsuarioSistema.findOne({ ...options, where: { correo_electronico: correo } });
      const listFor = (actor) => service.list(actor.user.id, 1);

      await service.submit(offer);
      let confirmToken = tokenFromLastEmail();
      const [pending] = await sequelize.query('SELECT id FROM cosechas.ofertas_productores_externos WHERE contacto_declarado->>\'correo_electronico\' = $email', { ...options, bind: { email: correo } });
      assert.equal((await listFor(a)).data.some((row) => row.id === pending[0].id), false);
      assert.equal(await findUser(), null);
      const countBeforeResend = messages.length;
      await service.resendConfirmation({ correo_electronico: correo });
      assert.equal(messages.length,countBeforeResend,'El reenvío inmediato respeta un minuto de espera');
      const previousToken = confirmToken;
      const [before] = await sequelize.query('SELECT imagenes_almacenamiento,confirmacion_hash FROM cosechas.ofertas_productores_externos WHERE id=$id', { ...options, bind: { id: pending[0].id } });
      await sequelize.query("UPDATE cosechas.ofertas_productores_externos SET confirmacion_vence_en=now()+interval '23 hours' WHERE id=$id", { ...options, bind: { id: pending[0].id } });
      const originalMailer = service.sendEmail;
      service.sendEmail = async () => { throw new Error('Correo temporalmente no disponible'); };
      await assert.rejects(service.resendConfirmation({correo_electronico:correo}),/Correo temporalmente/);
      const [afterFailure] = await sequelize.query('SELECT confirmacion_hash FROM cosechas.ofertas_productores_externos WHERE id=$id', { ...options, bind: { id: pending[0].id } });
      assert.equal(afterFailure[0].confirmacion_hash,before[0].confirmacion_hash,'Si falla el correo, se conserva el enlace anterior');
      service.sendEmail = originalMailer;
      await service.resendConfirmation({ correo_electronico: correo.toUpperCase() });
      confirmToken = tokenFromLastEmail();
      assert.notEqual(confirmToken,previousToken);
      await assert.rejects(service.confirm(previousToken),{statusCode:404});
      const [afterResend] = await sequelize.query("SELECT imagenes_almacenamiento,confirmacion_vence_en>now()+interval '23 hours 59 minutes' AS nuevo_plazo FROM cosechas.ofertas_productores_externos WHERE id=$id", { ...options, bind: { id: pending[0].id } });
      assert.deepEqual(afterResend[0].imagenes_almacenamiento,before[0].imagenes_almacenamiento);
      assert.equal(afterResend[0].nuevo_plazo,true);
      const databaseHash = (await import('node:crypto')).createHash('sha256').update(confirmToken).digest('hex');
      await assert.rejects(service.confirm(databaseHash), error => error.statusCode === 404 && /enlace original/.test(error.message));
      assert.equal((await listFor(a)).data.some(row => row.id === pending[0].id), false);
      const published = await service.confirm(confirmToken);
      await assert.rejects(service.confirm(confirmToken), { statusCode: 404 });
      const afterConfirmation = messages.length;
      await service.resendConfirmation({correo_electronico:correo});
      await service.resendConfirmation({correo_electronico:`no-existe-${suffix}@example.com`});
      assert.equal(messages.length,afterConfirmation,'No se reenvían ofertas publicadas ni correos desconocidos');
      await service.submit({ ...offer, variedad: 'Caturra' });
      const secondOffer = await service.confirm(tokenFromLastEmail());
      for (const actor of [a, b]) {
        const row = (await listFor(actor)).data.find((record) => record.id === published.id);
        assert.equal(row.estado, 'DISPONIBLE');
        assert.equal(row.municipio, 'Piendamó');
        assert.equal(row.correo_electronico, undefined);
        assert.equal(row.telefono_movil, undefined);
        assert.equal(row.permite_vinculacion_directa, false);
      }
      await assert.rejects(service.prepareDirectAcceptance(a.user.id, published.id), { statusCode: 409 });

      await service.invite(a.user.id, published.id);
      const expiredInvite = tokenFromLastEmail();
      assert.equal((await service.preview(expiredInvite)).razon_social, 'Empresa primera');
      assert.equal(await findUser(), null);
      assert.equal((await listFor(b)).data.some((row) => row.id === published.id), false);
      await assert.rejects(service.invite(b.user.id, published.id), { statusCode: 409 });
      await assert.rejects(service.invite(b.user.id, secondOffer.id), { statusCode: 409 });
      const forceExpiry = (column, id) => sequelize.query(`UPDATE cosechas.ofertas_productores_externos
        SET ${column} = now() - interval '1 second' WHERE id = $id`, { ...options, bind: { id } });
      await forceExpiry('invitacion_vence_en', published.id);
      await assert.rejects(service.preview(expiredInvite), { statusCode: 404 });
      await service.invite(b.user.id, published.id);
      const invitationToken = tokenFromLastEmail();

      await service.submit({ ...offer, correo_electronico: `vence-${suffix}@example.com` });
      const expiredConfirmation = tokenFromLastEmail();
      const expiredHash = (await import('node:crypto')).createHash('sha256').update(expiredConfirmation).digest('hex');
      await sequelize.query("UPDATE cosechas.ofertas_productores_externos SET confirmacion_vence_en=now()-interval '1 second' WHERE confirmacion_hash=$hash", { ...options, bind: { hash: expiredHash } });
      await assert.rejects(service.confirm(expiredConfirmation), error => error.statusCode === 404 && /venció/.test(error.message));
      await service.resendConfirmation({correo_electronico:`vence-${suffix}@example.com`});
      const expiredOffer = await service.confirm(tokenFromLastEmail());
      await forceExpiry('vence_en', expiredOffer.id);
      assert.equal((await listFor(a)).data.some((row) => row.id === expiredOffer.id), false);
      await assert.rejects(service.invite(a.user.id, expiredOffer.id), { statusCode: 409 });

      const activation = { token: invitationToken, contrasena: 'MiClaveDePrueba2026', tipo_documento: 'CC',
        numero_documento: String(Date.now()), genero: 'Femenino' };
      await service.accept(activation);
      const account = await findUser();
      assert.equal(account.rol_principal, 'CAFICULTOR');
      assert.equal(await bcrypt.compare(activation.contrasena, account.hash_contrasena), true);
      const profile = await Caficultor.findOne({ ...options, where: { usuario_id: account.id } });
      assert.equal(profile.empresa_exportadora_id, b.company.id);
      const precioAnterior = await preofertas.findLandingPrice(account.id, outer);
      assert.equal(Number(precioAnterior.precio_carga_cop), offer.precio_kg_cop * 125);
      assert.equal(precioAnterior.convertido, true);
      const linkedRows = await sequelize.query('SELECT vinculada_en, imagenes_almacenamiento FROM cosechas.ofertas_productores_externos WHERE id=$id', { ...options, bind: { id: published.id } });
      assert.ok(linkedRows[0][0].vinculada_en);
      assert.equal(linkedRows[0][0].imagenes_almacenamiento.length, 3);
      assert.ok(linkedRows[0][0].imagenes_almacenamiento.every(url => url.startsWith('/api/imagenes/ofertas-')));
      assert.equal((await listFor(b)).data.some(row => row.id === published.id), false);
      assert.equal((await listFor(a)).data.some((row) => row.id === published.id), false);
      assert.equal((await listFor(b)).data.some((row) => row.id === secondOffer.id), false);
      const afterLink = messages.length;
      await service.resendConfirmation({correo_electronico:correo});
      assert.equal(messages.length,afterLink,'No se recuperan solicitudes de productores ya vinculados');
      await assert.rejects(service.accept(activation), { statusCode: 404 });

      const directOffer = {
        ...offer, condiciones_version: '2026-12-16', correo_electronico: `directa-${suffix}@example.com`,
        numero_documento: String(Date.now() + 1), precio_carga_cop: offer.precio_kg_cop * 125 + 0.23,
      };
      await service.submit(directOffer);
      const direct = await service.confirm(tokenFromLastEmail());
      // Otra oferta del mismo correo no modifica los datos declarados para la primera.
      await service.submit({ ...directOffer, telefono_movil: '3111234567' });
      await service.confirm(tokenFromLastEmail());
      const preview = (await listFor(a)).data.find(row => row.id === direct.id);
      assert.equal(preview.permite_vinculacion_directa, true);
      assert.equal(preview.numero_documento, undefined);
      assert.equal(preview.telefono_movil, undefined);
      await assert.rejects(service.acceptDirect(a.user.id, direct.id, { contrasena: activation.contrasena }), { statusCode: 409 });
      const contact = await service.prepareDirectAcceptance(a.user.id, direct.id);
      assert.equal(contact.numero_documento, directOffer.numero_documento);
      assert.equal(contact.telefono_movil, directOffer.telefono_movil);
      await assert.rejects(service.prepareDirectAcceptance(b.user.id, direct.id), { statusCode: 409 });
      await assert.rejects(service.acceptDirect(b.user.id, direct.id, { contrasena: activation.contrasena }), { statusCode: 409 });
      const accepted = await service.acceptDirect(a.user.id, direct.id, { contrasena: activation.contrasena });
      const directProfile = await Caficultor.findByPk(accepted.caficultor_id, options);
      assert.equal(directProfile.empresa_exportadora_id, a.company.id);
      assert.equal(directProfile.numero_documento, directOffer.numero_documento);
      assert.equal(directProfile.telefono_movil, directOffer.telefono_movil);
      const precioPublicado = await preofertas.findLandingPrice(directProfile.usuario_id, outer);
      assert.equal(Number(precioPublicado.precio_carga_cop), directOffer.precio_carga_cop);
      assert.equal(precioPublicado.convertido, false);
      assert.equal(await preofertas.findLandingPrice(a.user.id, outer), null);
      throw rollback;
    }), (error) => error === rollback);
  } finally {
    await sequelize.close();
  }
});

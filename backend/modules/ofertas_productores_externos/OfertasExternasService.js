import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { EmailHelper } from '../../helpers/EmailHelper.js';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import UsuarioSistema from '../usuarios_sistema/UsuarioSistema.js';
import CaficultorRepository from '../caficultores/repository/CaficultorRepository.js';
import CaficultorService from '../caficultores/services/CaficultorService.js';
import OfertasExternasRepository from './OfertasExternasRepository.js';
import imageStorage from '../../services/ImageStorageService.js';
import { saveStoragePhotos } from './storagePhotos.js';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('hex');
const unavailable = () => new DomainError(ERROR_CATALOG.NOT_FOUND.code,
  'Este enlace venció o ya fue utilizado.', null, 404);
const conflict = (message) => new DomainError(ERROR_CATALOG.DUPLICATE_RESOURCE.code, message, null, 409);
const unavailableForLink = () => conflict('La oferta no está disponible para vinculación directa. Si sigue publicada, puedes invitar al productor.');
const mailError = () => new DomainError(ERROR_CATALOG.INTERNAL_ERROR.code,
  'No se pudo enviar el correo. Intenta nuevamente más tarde.', null, 503);

async function sendEmail(to, subject, message, path, label) {
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction && !EmailHelper.isConfigured()) throw mailError();
  const url = new URL(path, process.env.FRONTEND_URL || 'http://localhost:5173');
  const result = await EmailHelper.sendEmail({ to, subject,
    html: `<p>${message}</p><p><a href="${url.href}">${label}</a></p>` });
  if (!result.success || (isProduction && result.simulated) || result.data?.error) throw mailError();
  if (!isProduction && result.simulated) {
    console.info(`[CORREO SIMULADO LOCAL] Para: ${to} | Enlace: ${url.href}`);
  }
}

async function verifyCaptcha(token, ip) {
  if (process.env.NODE_ENV !== 'production') return;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    throw new DomainError(ERROR_CATALOG.INTERNAL_ERROR.code,
      'La verificación de seguridad no está disponible.', null, 503);
  }

  let result;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) result = await response.json();
  } catch {
    // El proveedor puede estar temporalmente inaccesible.
  }
  if (!result?.success) {
    throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
      'Completa nuevamente la verificación de seguridad.', null, 422);
  }
}

export default class OfertasExternasService {
  constructor(repository = new OfertasExternasRepository(), mailer = sendEmail, captcha = verifyCaptcha, storage = imageStorage) {
    this.repository = repository;
    this.sendEmail = mailer;
    this.verifyCaptcha = captcha;
    this.imageStorage = storage;
    this.caficultores = new CaficultorService(new CaficultorRepository());
  }

  async submit({ captcha, ...data }, ip) {
    await this.verifyCaptcha(captcha, ip);
    const { nombres, apellidos, correo_electronico, telefono_movil, numero_documento, departamento, municipio } = data;
    const contacto = { nombres, apellidos, correo_electronico, telefono_movil, numero_documento, departamento, municipio };
    const token = newToken();
    const files = await saveStoragePhotos(data.imagenes_almacenamiento, this.imageStorage);
    try { await this.repository.transaction(async (tx) => {
      await this.repository.save({ ...data, imagenes_almacenamiento: files.map(file => file.url), contacto, id: randomUUID(), productorId: randomUUID(),
        hash: hashToken(token) }, tx);
      await this.sendEmail(correo_electronico, 'Confirma tu oferta de café',
        'Confirma tu correo en las próximas 24 horas para publicar tu oferta. Estará disponible durante 15 días.',
        `/agregar-producto/confirmar#${token}`, 'Confirmar y publicar');
    }); } catch (error) { await this.imageStorage.cleanup(files); throw error; }
  }

  async confirm(token) {
    const hash = hashToken(token);
    return this.repository.transaction(async (tx) => {
      const productor = await this.repository.productorForOffer('confirmacion_hash', hash, tx);
      if (!productor) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code,
        'El enlace de confirmación no es válido o ya no está pendiente. Utiliza el enlace original de confirmación.', null, 404);
      await this.requireNewAccount(productor, tx);
      const offer = await this.repository.publish(hash, productor.id, tx);
      if (!offer) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code,
        'El enlace de confirmación venció. Solicita el reenvío para recibir un enlace nuevo sin repetir tu oferta.', null, 404);
      return offer;
    });
  }

  async resendConfirmation({ correo_electronico, captcha }, ip) {
    await this.verifyCaptcha(captcha, ip);
    const correo = correo_electronico.trim().toLowerCase();
    await this.repository.transaction(async tx => {
      const producer = await this.repository.pendingProducerByEmail(correo, tx);
      if (!producer) return;
      const token = newToken();
      const offer = await this.repository.renewConfirmation(producer.id, hashToken(token), tx);
      if (!offer) return;
      await this.sendEmail(correo, 'Nuevo enlace para confirmar tu oferta de café',
        'Solicitaste un nuevo enlace. Confirma tu correo en las próximas 24 horas. El enlace anterior dejó de ser válido; conservamos los datos y las fotos de tu oferta.',
        `/agregar-producto/confirmar#${token}`, 'Confirmar y publicar');
    });
  }

  async requireNewAccount(productor, tx) {
    if (productor.caficultor_id || await this.repository.cuentaExistente(productor.correo_electronico, tx)) {
      throw conflict('Este correo ya tiene una cuenta en ConexCoffee. Ingresa con tu cuenta existente.');
    }
  }

  async requireCompany(userId, tx) {
    const company = await this.repository.empresa(userId, tx);
    if (!company) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code,
      'No existe una empresa asociada a esta sesión.', null, 404);
    return company;
  }

  async list(userId, page) {
    const company = await this.requireCompany(userId);
    const offers = await this.repository.list(company.id, (page - 1) * 20);
    return { data: offers.slice(0, 20), meta: { page, hasNext: offers.length > 20 } };
  }

  async invite(userId, id) {
    const token = newToken();
    return this.repository.transaction(async (tx) => {
      const company = await this.requireCompany(userId, tx);
      const productor = await this.repository.productorForOffer('id', id, tx);
      if (!productor || productor.caficultor_id || await this.repository.cuentaExistente(productor.correo_electronico, tx)) {
        throw conflict('Esta oferta ya no está disponible.');
      }
      const offer = await this.repository.reserve(id, productor.id, company.id, hashToken(token), tx);
      if (!offer) throw conflict('La oferta venció o ya hay una invitación vigente para este productor.');
      await this.sendEmail(productor.correo_electronico, 'Una empresa quiere vincularte a ConexCoffee',
        'Una empresa está interesada en tu oferta de café. Abre el enlace para conocerla y decidir si quieres vincularte.',
        `/agregar-producto/invitacion#${token}`, 'Revisar invitación');
      return offer;
    });
  }

  async preview(token) {
    const offer = await this.repository.invitation(hashToken(token));
    if (!offer) throw unavailable();
    const { empresa_id: _companyId, empresa_usuario_id: _userId, ...details } = offer;
    return details;
  }

  async accept({ token, captcha, contrasena, tipo_documento, numero_documento, genero }, ip) {
    await this.verifyCaptcha(captcha, ip);
    const hash = hashToken(token);
    const hash_contrasena = await bcrypt.hash(contrasena, 10);
    try {
      await this.repository.transaction(async (tx) => {
        const productor = await this.repository.productorForOffer('invitacion_hash', hash, tx);
        if (!productor) throw unavailable();
        const offer = await this.repository.invitation(hash, tx);
        if (!offer) throw unavailable();
        await this.requireNewAccount(productor, tx);

        const user = await UsuarioSistema.create({
          correo_electronico: productor.correo_electronico, hash_contrasena,
          rol_principal: 'CAFICULTOR', esta_activo: true, correo_verificado: true,
          creado_por_usuario_id: offer.empresa_usuario_id,
        }, { transaction: tx, logging: false });
        const { nombres, apellidos, telefono_movil, departamento, municipio } = productor;
        const caficultor = await this.caficultores.create({
          usuario_id: user.id, empresa_exportadora_id: offer.empresa_id,
          nombres, apellidos, telefono_movil, departamento, municipio, tipo_documento, numero_documento, genero,
        }, { transaction: tx, logging: false });
        await this.repository.link(offer.id, productor.id, caficultor.id, offer.empresa_id, tx);
      });
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError') {
        throw conflict('Ya existe un perfil con ese documento o una cuenta con ese correo.');
      }
      throw error;
    }
  }

  async prepareDirectAcceptance(userId, id) {
    return this.repository.transaction(async (tx) => {
      const company = await this.requireCompany(userId, tx);
      const productor = await this.repository.productorForOffer('id', id, tx);
      if (!productor) throw unavailableForLink();
      await this.requireNewAccount(productor, tx);
      const reservation = await this.repository.reserveDirect(id, productor.id, company.id, tx);
      if (!reservation) throw unavailableForLink();
      return reservation;
    });
  }

  async acceptDirect(userId, id, { contrasena }) {
    const hash_contrasena = await bcrypt.hash(contrasena, 10);
    let result;
    try {
      result = await this.repository.transaction(async (tx) => {
        const company = await this.requireCompany(userId, tx);
        const productor = await this.repository.productorForOffer('id', id, tx);
        if (!productor) throw unavailableForLink();
        await this.requireNewAccount(productor, tx);
        const offer = await this.repository.directReservation(id, company.id, tx);
        if (!offer) throw conflict('La reserva ya no está activa. Abre de nuevo la opción de crear cuenta.');

        const user = await UsuarioSistema.create({
          correo_electronico: productor.correo_electronico, hash_contrasena,
          rol_principal: 'CAFICULTOR', esta_activo: true, correo_verificado: true,
          creado_por_usuario_id: userId,
        }, { transaction: tx, logging: false });

        const { nombres, apellidos, telefono_movil, departamento, municipio, numero_documento } = offer;
        const caficultor = await this.caficultores.create({
          usuario_id: user.id, empresa_exportadora_id: company.id,
          nombres, apellidos, telefono_movil, departamento, municipio,
          tipo_documento: 'CC', numero_documento, genero: 'Prefiero no responder',
        }, { transaction: tx, logging: false });

        await this.repository.link(id, productor.id, caficultor.id, company.id, tx);
        return {
          oferta_id: id,
          caficultor_id: caficultor.id,
          correo_electronico: productor.correo_electronico,
          productor_nombre: `${nombres} ${apellidos}`.trim(),
          empresa: company.razon_social,
        };
      });
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError') {
        throw conflict('Ya existe un perfil con ese documento o una cuenta con ese correo.');
      }
      throw error;
    }

    let correo_enviado = false;
    if (process.env.NODE_ENV === 'production' && EmailHelper.isConfigured()) {
      try {
        await this.sendEmail(
          result.correo_electronico,
          `${result.empresa} aceptó tu oferta en ConexCoffee`,
          `Tu oferta fue aceptada por ${result.empresa} y ya tienes cuenta de caficultor. Ingresa con tu correo (${result.correo_electronico}) y la contraseña asignada por la empresa.`,
          '/login',
          'Iniciar sesión en ConexCoffee'
        );
        correo_enviado = true;
      } catch {
        correo_enviado = false;
      }
    }

    return { ...result, correo_enviado };
  }

  async listLiberadas(userId, page) {
    await this.requireCompany(userId);
    const offers = await this.repository.listReleasedPreoffers((page - 1) * 20);
    return { data: offers.slice(0, 20), meta: { page, hasNext: offers.length > 20 } };
  }

  async liberarPreoferta(userId, preofertaId) {
    return this.repository.transaction(async (tx) => {
      const company = await this.requireCompany(userId, tx);
      const updated = await this.repository.releasePreoffer(preofertaId, company.id, tx);
      if (!updated) {
        throw conflict('No se pudo liberar esta preoferta (puede estar contratada, cancelada o no pertenecer a tu empresa).');
      }
      return updated;
    });
  }

  async aceptarLiberada(userId, preofertaId) {
    return this.repository.transaction(async (tx) => {
      const company = await this.requireCompany(userId, tx);
      const updated = await this.repository.takeReleasedPreoffer(preofertaId, company.id, tx);
      if (!updated) {
        throw conflict('Esta oferta libre ya fue tomada por otra empresa o expiró.');
      }
      return updated;
    });
  }

  async notifyExpired() {
    if (!EmailHelper.isConfigured()) return;
    const processedIds = [];
    for (let index = 0; index < 20; index++) {
      try {
        const hasOffer = await this.repository.transaction(async (tx) => {
          const offer = await this.repository.nextExpired(processedIds, tx);
          if (!offer) return false;
          processedIds.push(offer.id);
          await this.sendEmail(offer.correo_electronico, 'Tu oferta de café venció',
            'Tu oferta dejó de estar visible. Si todavía tienes café disponible, puedes publicar otra oferta.',
            '/agregar-producto', 'Publicar una oferta');
          await this.repository.markExpiredNotified(offer.id, tx);
          return true;
        });
        if (!hasOffer) break;
      } catch (error) {
        if (error.statusCode !== 503) throw error;
      }
    }
  }
}

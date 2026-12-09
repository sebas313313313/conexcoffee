import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import BaseService from '../../baseService.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import { sequelize } from '../../../config/database.js';

const ROLE_TO_FRONTEND = {
  ADMINISTRADOR: 'superadmin',
  EMPRESA_EXPORTADORA: 'empresa',
  ASISTENTE_TECNICO: 'tecnico',
  CAFICULTOR: 'caficultor',
  LABORATORIO: 'laboratorio',
  CATADOR: 'catador',
  BROKER: 'broker',
  COMPRADOR_INTERNACIONAL: 'comprador',
};

const FRONTEND_TO_ROLE = {
  superadmin: 'ADMINISTRADOR',
  empresa: 'EMPRESA_EXPORTADORA',
  tecnico: 'ASISTENTE_TECNICO',
  caficultor: 'CAFICULTOR',
  laboratorio: 'LABORATORIO',
  catador: 'CATADOR',
  broker: 'BROKER',
  comprador: 'COMPRADOR_INTERNACIONAL',
};
const PUBLIC_ROLES = new Set([
  'ASISTENTE_TECNICO', 'CAFICULTOR', 'LABORATORIO', 'CATADOR',
  'BROKER', 'COMPRADOR_INTERNACIONAL',
]);
const ALL_ROLES = new Set(Object.keys(ROLE_TO_FRONTEND));

const ROLE_PROFILE_CONFIG = {
  ADMINISTRADOR: {
    table: 'personas.administradores',
    columns: 'id, nombres, apellidos, cargo, departamento',
    idKey: 'administrador_id',
    getName: (row) => `${row.nombres} ${row.apellidos}`.trim(),
  },
  EMPRESA_EXPORTADORA: {
    table: 'personas.empresas_exportadoras',
    columns: 'id, nit, razon_social, nombre_comercial, representante_legal, telefono_contacto',
    idKey: 'empresa_id',
    getName: (row) => row.nombre_comercial || row.razon_social,
  },
  ASISTENTE_TECNICO: {
    table: 'personas.asistentes_tecnicos',
    columns: 'id, empresa_id, nombres, apellidos, profesion, tarjeta_profesional, telefono_movil',
    idKey: 'tecnico_id',
    getName: (row) => `${row.nombres} ${row.apellidos}`.trim(),
  },
  CAFICULTOR: {
    table: 'personas.caficultores',
    columns: 'id, numero_documento, nombres, apellidos, telefono_movil, departamento, municipio, billetera_saldo_cop',
    idKey: 'caficultor_id',
    getName: (row) => `${row.nombres} ${row.apellidos}`.trim(),
  },
  LABORATORIO: {
    table: 'personas.laboratorios',
    columns: 'id, empresa_id, nit, nombre_laboratorio, responsable_tecnico, municipio, departamento',
    idKey: 'laboratorio_id',
    getName: (row) => row.nombre_laboratorio,
  },
  CATADOR: {
    table: 'personas.catadores',
    columns: 'id, empresa_id, laboratorio_id, nombres, apellidos, codigo_certificado_q_grader, telefono_movil',
    idKey: 'catador_id',
    getName: (row) => `${row.nombres} ${row.apellidos}`.trim(),
  },
  BROKER: {
    table: 'personas.brokers',
    columns: 'id, nombre_empresa, pais_operacion, ciudad, telefono_contacto',
    idKey: 'broker_id',
    getName: (row) => row.nombre_empresa,
  },
  COMPRADOR_INTERNACIONAL: {
    table: 'personas.compradores_internacionales',
    columns: 'id, nombre_empresa, tipo_entidad, pais_destino, ciudad, telefono_contacto',
    idKey: 'comprador_id',
    getName: (row) => row.nombre_empresa,
  },
};

class UsuarioSistemaService extends BaseService {
  /**
   * @param {import('../repository/UsuarioSistemaRepository.js').default} repository
   */
  constructor(repository) {
    super(repository, 'Usuario del Sistema');
  }

  /**
   * Enriquece el objeto usuario consultando primero al usuario en DB y luego su perfil en `personas`
   */
  async enrichUser(userRecord) {
    const rawId = userRecord?.id;
    const dbUser = rawId ? await this.repository.findById(rawId) : null;
    if (!dbUser) {
      throw new DomainError(
        ERROR_CATALOG.NOT_FOUND.code,
        'Usuario no encontrado en la base de datos',
        null,
        404
      );
    }

    const userObj = dbUser.toJSON ? dbUser.toJSON() : { ...dbUser };
    delete userObj.hash_contrasena;

    const frontendRole = ROLE_TO_FRONTEND[userObj.rol_principal];
    if (!frontendRole) {
      throw new DomainError(
        ERROR_CATALOG.ROLE_UNAUTHORIZED.code,
        'Rol de usuario no válido',
        null,
        403
      );
    }

    let nombre = userObj.correo_electronico?.split('@')[0] || 'Usuario';
    let actorInfo = {};

    const profileCfg = ROLE_PROFILE_CONFIG[userObj.rol_principal];
    if (profileCfg) {
      const [rows] = await sequelize.query(
        `SELECT ${profileCfg.columns} FROM ${profileCfg.table} WHERE usuario_id = :uid LIMIT 1`,
        { replacements: { uid: userObj.id } }
      );
      if (rows[0]) {
        nombre = profileCfg.getName(rows[0]) || nombre;
        actorInfo = { [profileCfg.idKey]: rows[0].id, ...rows[0] };
      }
    }

    return {
      ...actorInfo,
      ...userObj,
      email: userObj.correo_electronico,
      role: frontendRole,
      name: nombre,
      nombre,
    };
  }

  /**
   * Registro de nuevo usuario
   */
  async register(payload, { publicRegistration = true } = {}) {
    const rawEmail = payload.correo_electronico || payload.email || '';
    const rawPass = payload.contrasena || payload.password || 'Password123!';
    const rawRol = payload.rol_principal || FRONTEND_TO_ROLE[payload.role] || 'COMPRADOR_INTERNACIONAL';
    if ((payload.role && !FRONTEND_TO_ROLE[payload.role]) ||
        !ALL_ROLES.has(rawRol) || (publicRegistration && !PUBLIC_ROLES.has(rawRol)) ||
        (payload.rol_principal && payload.role && FRONTEND_TO_ROLE[payload.role] !== rawRol)) {
      throw new DomainError(
        ERROR_CATALOG.ROLE_UNAUTHORIZED.code,
        'El rol solicitado no está permitido para este registro',
        null,
        403
      );
    }
    const creado_por_usuario_id = payload.creado_por_usuario_id || null;

    const email = rawEmail.toLowerCase().trim();
    const existing = await this.repository.findByEmail(email);
    if (existing) {
      throw new DomainError(
        ERROR_CATALOG.DUPLICATE_RESOURCE.code,
        'El correo electrónico ya se encuentra registrado en ConexCoffee',
        `Email: ${email}`,
        409
      );
    }

    const salt = await bcrypt.genSalt(10);
    const hash_contrasena = await bcrypt.hash(rawPass, salt);

    const newUser = await this.repository.create({
      correo_electronico: email,
      hash_contrasena,
      rol_principal: rawRol,
      creado_por_usuario_id,
      esta_activo: true,
      correo_verificado: true,
    });

    // Si es un comprador registrado desde el formulario público, crear su registro en personas.compradores_internacionales
    if (rawRol === 'COMPRADOR_INTERNACIONAL' && (payload.company || payload.firstName || payload.nombre_empresa)) {
      try {
        const nombreEmpresa =
          payload.nombre_empresa ||
          payload.company ||
          `${payload.firstName || ''} ${payload.lastName || ''}`.trim() ||
          'Comprador Internacional';
        await sequelize.query(
          `INSERT INTO personas.compradores_internacionales
            (usuario_id, tipo_entidad, nombre_empresa, identificacion_tributaria, pais_destino, ciudad, direccion_entrega, telefono_contacto, activo)
           VALUES (:uid, :tipo, :empresa, :taxId, :pais, :ciudad, :dir, :tel, true)
           ON CONFLICT DO NOTHING`,
          {
            replacements: {
              uid: newUser.id,
              tipo: payload.tipo_entidad || 'TOSTADOR_ARTESANAL',
              empresa: nombreEmpresa,
              taxId: payload.identificacion_tributaria || payload.taxId || `TAX-${Date.now()}`,
              pais: payload.pais_destino || payload.country || 'Estados Unidos',
              ciudad: payload.ciudad || payload.city || 'Miami',
              dir: payload.direccion_entrega || payload.address || 'Dirección Principal',
              tel: payload.telefono_contacto || payload.phone || '+1000000000',
            },
          }
        );
      } catch (_) {}
    }

    const enriched = await this.enrichUser(newUser);
    return {
      user: enriched,
      usuario: enriched,
      message: 'Usuario registrado exitosamente',
    };
  }

  /**
   * Autenticación de usuario con emisión de JWT
   */
  async login(correo_electronico, contrasena) {
    const email = (correo_electronico || '').toLowerCase().trim();
    const user = await this.repository.findByEmail(email);

    if (!user || !user.esta_activo) {
      throw new DomainError(
        ERROR_CATALOG.INVALID_CREDENTIALS.code,
        'Credenciales inválidas o cuenta inactiva',
        'Verificar correo y contraseña o activar la cuenta.',
        401
      );
    }

    const isMatch = await bcrypt.compare(contrasena || '', user.hash_contrasena);
    if (!isMatch) {
      await user.increment('intentos_fallidos');
      throw new DomainError(
        ERROR_CATALOG.INVALID_CREDENTIALS.code,
        'Credenciales inválidas o cuenta inactiva',
        'Verificar correo y contraseña o activar la cuenta.',
        401
      );
    }

    await user.update({
      intentos_fallidos: 0,
      ultimo_acceso: new Date()
    });

    const token = jwt.sign(
      {
        id: user.id,
        correo_electronico: user.correo_electronico,
        rol_principal: user.rol_principal
      },
      process.env.JWT_SECRET || 'conexcoffee_secret_key',
      { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
    );

    const enriched = await this.enrichUser(user);

    return {
      token,
      usuario: enriched,
      user: enriched,
    };
  }

  /**
   * Obtener perfil del usuario autenticado
   */
  async getProfile(userId) {
    const user = await this.getById(userId);
    const enriched = await this.enrichUser(user);
    const profileIds = [
      'caficultor_id',
      'empresa_id',
      'administrador_id',
      'tecnico_id',
      'laboratorio_id',
      'catador_id',
      'broker_id',
      'comprador_id',
    ];
    const clean = {
      id: enriched.id,
      nombre: enriched.nombre,
      name: enriched.name,
      email: enriched.email,
      correo_electronico: enriched.correo_electronico,
      role: enriched.role,
      rol_principal: enriched.rol_principal,
    };
    for (const key of profileIds) {
      if (enriched[key]) clean[key] = enriched[key];
    }
    return clean;
  }

  /**
   * Sobrescribe getAll para nunca exponer hash_contrasena
   */
  async getAll(queryParams = {}) {
    const result = await super.getAll(queryParams);
    const cleanRows = await Promise.all(
      (result.data || []).map((u) => this.enrichUser(u))
    );
    return {
      data: cleanRows,
      meta: result.meta,
    };
  }

  /**
   * Sobrescribe create para permitir crear usuarios desde panel SuperAdmin
   */
  async create(data) {
    if (data.contrasena || data.password || !data.hash_contrasena) {
      const reg = await this.register(data, { publicRegistration: false });
      return reg.usuario;
    }
    return await super.create(data);
  }

  async update(id, data, options = {}) {
    const user = await this.getById(id);
    if ((data.rol_principal && data.rol_principal !== user.rol_principal) ||
        (data.role && FRONTEND_TO_ROLE[data.role] !== user.rol_principal)) {
      throw new DomainError(
        ERROR_CATALOG.ROLE_UNAUTHORIZED.code,
        'El rol de un usuario existente no se puede modificar',
        null,
        403
      );
    }
    const { rol_principal: _role, role: _frontendRole, ...safeData } = data;
    return await super.update(id, safeData, options);
  }

  /**
   * Cambio de contraseña
   */
  async changePassword(userId, contrasenaActual, nuevaContrasena) {
    const user = await this.repository.findById(userId);
    if (!user) {
      throw new DomainError(
        ERROR_CATALOG.NOT_FOUND.code,
        'Usuario no encontrado',
        null,
        404
      );
    }

    const isMatch = await bcrypt.compare(contrasenaActual, user.hash_contrasena);
    if (!isMatch) {
      throw new DomainError(
        ERROR_CATALOG.INVALID_CREDENTIALS.code,
        'La contraseña actual ingresada es incorrecta',
        null,
        400
      );
    }

    const salt = await bcrypt.genSalt(10);
    const hash_contrasena = await bcrypt.hash(nuevaContrasena, salt);
    await user.update({ hash_contrasena });

    return { mensaje: 'Contraseña actualizada exitosamente' };
  }
}

export default UsuarioSistemaService;

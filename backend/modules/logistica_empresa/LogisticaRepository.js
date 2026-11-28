import { sequelize } from '../../config/database.js';

export default class LogisticaRepository {
  transaction(callback) { return sequelize.transaction(callback); }
  async rows(sql, replacements = {}, transaction) {
    const [rows] = await sequelize.query(sql, { replacements, transaction });
    return rows;
  }
  async one(sql, replacements = {}, transaction) { return (await this.rows(sql, replacements, transaction))[0] || null; }
}

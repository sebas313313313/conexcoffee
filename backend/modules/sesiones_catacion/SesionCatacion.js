import {DataTypes,Model} from 'sequelize';
import {sequelize} from '../../config/database.js';
class SesionCatacion extends Model {}
SesionCatacion.init({
 id:{type:DataTypes.UUID,primaryKey:true,defaultValue:DataTypes.UUIDV4},
 codigo_sesion:{type:DataTypes.STRING(30),allowNull:false,unique:true},titulo:{type:DataTypes.STRING(200),allowNull:false},
 objetivo:{type:DataTypes.TEXT,allowNull:false},laboratorio_id:{type:DataTypes.UUID,allowNull:false},
 empresa_creadora_id:{type:DataTypes.UUID,allowNull:false},creado_por:{type:DataTypes.UUID,allowNull:false},
 total_muestras:{type:DataTypes.INTEGER,allowNull:false},fecha_sesion:{type:DataTypes.DATE,allowNull:false},
},{sequelize,modelName:'SesionCatacion',tableName:'sesiones_catacion',schema:'calidad',timestamps:false});
export default SesionCatacion;

import {DataTypes,Model} from 'sequelize';
import {sequelize} from '../../config/database.js';
class MuestraSesionCatacion extends Model {}
MuestraSesionCatacion.init({
 id:{type:DataTypes.UUID,primaryKey:true,defaultValue:DataTypes.UUIDV4},
 sesion_id:{type:DataTypes.UUID,allowNull:false},evaluacion_fisica_id:{type:DataTypes.UUID,allowNull:false},
 numero_muestra:{type:DataTypes.INTEGER,allowNull:false},cantidad_tazas:{type:DataTypes.INTEGER,allowNull:false,defaultValue:5},
},{sequelize,modelName:'MuestraSesionCatacion',tableName:'muestras_sesion_catacion',schema:'calidad',timestamps:false});
export default MuestraSesionCatacion;

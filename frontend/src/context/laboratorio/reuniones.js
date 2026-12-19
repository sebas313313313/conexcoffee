import axiosClient from '../../config/clienteAxios.js';
import toast from 'react-hot-toast';
export function createReunionesActions(refetch) {
 return {
  consultarMuestrasCatacion:async signal=>(await axiosClient.get('/sesiones-catacion/muestras-disponibles',{signal,strictResponse:true})).data,
  crearReunionCatacion:async payload=>{
   const {data}=await axiosClient.post('/sesiones-catacion',payload,{strictResponse:true});
   try {await refetch();}catch{toast.error('La reunión quedó creada. Actualiza la vista para consultarla.');}
   return data;
  },
 };
}

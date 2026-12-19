import axiosClient from '../../config/clienteAxios.js';
import { normalizeBlogPost } from '@/features/landing/data/blogData';

const isUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));

export function createBlogActions() {
  const listarPublicaciones = async (page = 1) => {
    const { data, meta } = await axiosClient.get('/publicaciones-blog', {
      params: { page, limit: 20 }, strictResponse: true,
    });
    return { publicaciones: (Array.isArray(data) ? data : []).map(normalizeBlogPost), meta };
  };

  const guardarPublicacion = async (payload, id) => {
    if (id && !isUuid(id)) throw new Error('Esta publicación no existe en el servidor. Créala como una publicación nueva.');
    const response = id
      ? await axiosClient.put('/publicaciones-blog/' + id, payload, { strictResponse: true })
      : await axiosClient.post('/publicaciones-blog', payload, { strictResponse: true });
    if (!isUuid(response?.data?.id) || !response.data.imagen_destacada_url
      || response.data.imagen_destacada_url.startsWith('data:')) {
      throw new Error('El servidor no confirmó el guardado de la publicación y su imagen.');
    }
    return normalizeBlogPost(response.data);
  };

  const eliminarPublicacion = async id => {
    if (!isUuid(id)) throw new Error('La publicación no existe en el servidor.');
    await axiosClient.delete('/publicaciones-blog/' + id, { strictResponse: true });
  };

  const listarProductoresBlog = async () => {
    try {
      const response = await axiosClient.get('/caficultores', {
        params: { page: 1, limit: 100 },
      });
      return Array.isArray(response?.data) ? response.data : [];
    } catch {
      return [];
    }
  };

  return {
    listarPublicaciones,
    guardarPublicacion,
    eliminarPublicacion,
    listarProductoresBlog,
  };
}

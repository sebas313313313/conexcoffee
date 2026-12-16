/**
 * Suscripción persistente del navegador, activada por una acción del usuario.
 * Se elimina explícitamente al desactivar notificaciones o cerrar sesión;
 * desmontar un componente no debe cancelar las notificaciones del navegador.
 */
export function createPushActions(api) {
  const localSubscription = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
    const registration = await navigator.serviceWorker.getRegistration('/');
    return registration?.pushManager.getSubscription() || null;
  };

  const getPushSubscription = async () => {
    const subscription=await localSubscription();
    if(!subscription)return null;
    const {data}=await api.get('/web-push/subscription',{params:{endpoint:subscription.endpoint},strictResponse:true});
    return data?.subscribed?subscription:null;
  };

  const enablePush = async () => {
    if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      throw new Error('Este navegador requiere HTTPS o localhost para activar notificaciones.');
    }
    const { data } = await api.get('/web-push/public-key', { strictResponse: true });
    const key = data?.publicKey;
    if (!key) throw new Error('La clave pública de notificaciones no está disponible.');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('El navegador no concedió permiso para notificaciones.');
    const registration = await navigator.serviceWorker.register('/push-sw.js');
    const padding = '='.repeat((4 - key.length % 4) % 4);
    const binary = atob((key + padding).replace(/-/g, '+').replace(/_/g, '/'));
    const applicationServerKey = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const activeRegistration=registration.active?registration:await navigator.serviceWorker.ready;
    const pushManager=activeRegistration?.pushManager || registration.pushManager;
    let existing = await pushManager.getSubscription();
    const previousKey=existing?.options?.applicationServerKey;
    if(previousKey && Array.from(new Uint8Array(previousKey)).join(',')!==Array.from(applicationServerKey).join(',')) {
      await api.delete('/web-push/subscription',{data:{endpoint:existing.endpoint},strictResponse:true});
      await existing.unsubscribe();existing=null;
    }
    const subscription = existing || await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    try {
      await api.post('/web-push/subscription', { subscription: subscription.toJSON() }, { strictResponse: true });
    } catch (error) {
      if (!existing) await subscription.unsubscribe();
      throw error;
    }
    return subscription;
  };

  const disablePush = async () => {
    const subscription = await localSubscription();
    if (!subscription) return;
    await api.delete('/web-push/subscription', {
      data: { endpoint: subscription.endpoint }, strictResponse: true,
    });
    await subscription.unsubscribe();
  };

  const testPush = async () => {
    const subscription=await getPushSubscription();
    if(!subscription)throw new Error('Activa primero las notificaciones en este navegador.');
    return (await api.post('/web-push/test',{endpoint:subscription.endpoint},{strictResponse:true})).data;
  };
  return { getPushSubscription, enablePush, disablePush, testPush };
}


const BASE_LOCAL = "http://localhost:5001";
const BASE_TUNEL = "https://pfdw6f4n-5001.use2.devtunnels.ms";

const esLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
export const BASE = esLocal ? BASE_LOCAL : BASE_TUNEL;

export const API = {
    Perfil: `${BASE}/api/perfil`,
    Productos: `${BASE}/api/productos`,
    Categorias: `${BASE}/api/categorias`,
    Drops: `${BASE}/api/drops`,
    Inventario: `${BASE}/api/inventario`,
    Sesion: `${BASE}/api/sesion`,
    Seguridad: `${BASE}/api/seguridad`,
    Direcciones: `${BASE}/api/direcciones`,
    MetodosPago: `${BASE}/api/metodos-pago`,
    Pedidos: `${BASE}/api/pedidos`,
    Soporte: `${BASE}/api/soporte`,
    Notificaciones: `${BASE}/api/notificaciones`,
};

$.ajaxPrefilter(function (opciones) {
    if (opciones.url.startsWith(BASE + '/')) {
        opciones.xhrFields = {
            ...opciones.xhrFields,
            withCredentials: true
        };
    }
});

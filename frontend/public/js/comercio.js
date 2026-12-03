import { API } from './confi.js';
export function solicitar(url, metodo = 'GET', datos) {
    return $.ajax({ url, type: metodo, dataType: 'json',
        ...(datos === undefined ? {} : { contentType: 'application/json', data: JSON.stringify(datos) }) });
}
export function mensajeError(xhr) { return xhr.responseJSON?.mensaje || 'No se pudo completar la solicitud. Revisa la conexión'; }
export function moneda(valor) {
    const numero = valor?.$numberDecimal ?? valor;
    return Number(numero).toLocaleString('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 2 });
}
export function fecha(valor) { return valor ? new Date(valor).toLocaleString('es-CR') : 'Sin fecha'; }
export async function comprobarSesion(rol) {
    try {
        const usuario = await solicitar(API.Sesion + '/actual');
        if (rol && usuario.rol !== rol) throw { responseJSON: { mensaje: 'Esta sección requiere el rol ' + rol } };
        return usuario;
    } catch (xhr) {
        if (xhr.status === 401) location.href = 'sesion.html';
        throw xhr;
    }
}
export function guardarCarrito(lineas) { sessionStorage.setItem('tico_carrito', JSON.stringify(lineas)); }
export function leerCarrito() {
    try {
        const lineas = JSON.parse(sessionStorage.getItem('tico_carrito') || '[]');
        if (!Array.isArray(lineas) || lineas.length > 20) return [];
        return lineas.filter(item => /^[a-f0-9]{24}$/.test(item.inventario_id) && Number.isInteger(item.cantidad) && item.cantidad >= 1 && item.cantidad <= 99);
    } catch { return []; }
}

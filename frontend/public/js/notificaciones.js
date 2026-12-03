import { API } from './confi.js';
import { solicitar, mensajeError, fecha, comprobarSesion } from './comercio.js';
let pagina = 1;
async function cargar() {
    const resultado = await solicitar(API.Notificaciones + '?pagina=' + pagina); $('#listaNotificaciones').empty();
    resultado.datos.forEach(item => $('#listaNotificaciones').append($('<article>').addClass('card mb-3').append(
        $('<div>').addClass('card-body').append($('<h2>').addClass('h5').text(item.asunto),
            $('<p>').text(item.mensaje), $('<p>').addClass('small text-secondary').text(`${fecha(item.fecha_envio)} · ${item.canal} · ${item.estado} · ${item.destinatario}`)))));
    if (!resultado.datos.length) $('#listaNotificaciones').append($('<p>').text('Todavía no hay notificaciones.'));
    $('#paginaNotificaciones').text(`Página ${pagina} · ${resultado.total} notificaciones`);
    $('#anteriorNotificaciones').prop('disabled', pagina <= 1); $('#siguienteNotificaciones').prop('disabled', pagina * resultado.por_pagina >= resultado.total);
}
async function recargar() { try { await cargar(); } catch (xhr) { $('#mensajeNotificaciones').text(mensajeError(xhr)); } }
$('#anteriorNotificaciones').on('click', () => { if (pagina > 1) pagina--; recargar(); });
$('#siguienteNotificaciones').on('click', () => { pagina++; recargar(); });
(async () => { try { await comprobarSesion(); $('#contenidoNotificaciones').prop('hidden', false); await cargar(); } catch (xhr) { $('#mensajeNotificaciones').text(mensajeError(xhr)); } })();

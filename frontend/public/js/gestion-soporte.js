import { API } from './confi.js';
import { solicitar, mensajeError, fecha, comprobarSesion } from './comercio.js';
let pagina = 1; let ocupado = false;
async function cargar() {
    const parametros = new URLSearchParams({ pagina }); if ($('#estadoSoporte').val()) parametros.set('estado', $('#estadoSoporte').val());
    const resultado = await solicitar(API.Soporte + '?' + parametros); $('#listaSoporte').empty();
    resultado.datos.forEach(ticket => {
        const cuerpo = $('<div>').addClass('card-body').append($('<h2>').addClass('h5').text(ticket.asunto),
            $('<p>').text(`${ticket._id} · ${ticket.estado} · ${fecha(ticket.fecha_solicitud)}`),
            $('<p>').text((ticket.nombre_contacto || '') + ' · ' + ticket.correo_contacto + ' · ' + ticket.tipo_solicitud), $('<p>').text(ticket.mensaje));
        const historial = $('<details>').append($('<summary>').text('Ver historial'));
        (ticket.seguimiento || []).forEach(item => historial.append($('<p>').text(`${fecha(item.fecha)} · ${item.estado || ''}: ${item.comentario}`)));
        cuerpo.append(historial);
        const formulario = $('<form>').addClass('mt-3');
        const estado = $('<select>').attr('aria-label', 'Estado de la solicitud').addClass('form-select mb-2');
        const opciones = ticket.estado === 'resuelta' ? ['resuelta'] : ticket.estado === 'en_proceso' ? ['en_proceso', 'resuelta'] : ['pendiente', 'en_proceso', 'resuelta'];
        opciones.forEach(valor => estado.append($('<option>').val(valor).text(valor)));
        const comentario = $('<textarea>').attr({ required: true, maxlength: 1000, 'aria-label': 'Comentario de seguimiento', placeholder: 'Respuesta o comentario para el cliente' }).addClass('form-control mb-2');
        formulario.append(estado, comentario, $('<button>').attr('type', 'submit').addClass('btn btn-primary').text('Guardar seguimiento'));
        formulario.on('submit', async evento => {
            evento.preventDefault(); if (ocupado) return; ocupado = true; $('#listaSoporte button').prop('disabled', true);
            try {
                const respuesta = await solicitar(API.Soporte + '/' + ticket._id + '/seguimiento', 'PATCH', { estado: estado.val(), comentario: comentario.val() });
                $('#mensajeGestionSoporte').text(respuesta.mensaje);
            } catch (xhr) { $('#mensajeGestionSoporte').text(mensajeError(xhr)); }
            finally { ocupado = false; try { await cargar(); } catch (xhr) { $('#mensajeGestionSoporte').text(mensajeError(xhr)); } }
        });
        cuerpo.append(formulario); $('#listaSoporte').append($('<article>').addClass('card mb-3').append(cuerpo));
    });
    if (!resultado.datos.length) $('#listaSoporte').append($('<p>').text('No hay solicitudes para este filtro.'));
    $('#paginaSoporte').text(`Página ${pagina} · ${resultado.total} solicitudes`);
    $('#anteriorSoporte').prop('disabled', pagina <= 1); $('#siguienteSoporte').prop('disabled', pagina * resultado.por_pagina >= resultado.total);
}
async function recargar() { try { await cargar(); } catch (xhr) { $('#mensajeGestionSoporte').text(mensajeError(xhr)); } }
$('#filtroSoporte').on('submit', evento => { evento.preventDefault(); pagina = 1; recargar(); });
$('#anteriorSoporte').on('click', () => { if (pagina > 1) pagina--; recargar(); });
$('#siguienteSoporte').on('click', () => { pagina++; recargar(); });
(async () => { try { await comprobarSesion('Administrador'); $('#contenidoGestionSoporte').prop('hidden', false); await cargar(); } catch (xhr) { $('#mensajeGestionSoporte').text(mensajeError(xhr)); } })();

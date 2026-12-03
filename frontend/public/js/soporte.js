import { API } from './confi.js';
import { solicitar, mensajeError, fecha } from './comercio.js';
$('#formSoporte').on('submit', async evento => {
    evento.preventDefault(); $('#camposSoporte').prop('disabled', true); $('#resultadoSoporte').text('Registrando tu solicitud...');
    try {
        const datos = {};
        ['nombre_contacto', 'correo_contacto', 'tipo_solicitud', 'asunto', 'mensaje'].forEach(campo => { datos[campo] = $('#' + campo + 'Soporte').val(); });
        const respuesta = await solicitar(API.Soporte, 'POST', datos);
        $('#resultadoSoporte').text(respuesta.mensaje + '. Número de solicitud: ' + respuesta.data._id);
        $('#formSoporte')[0].reset(); await cargarMias();
    } catch (xhr) { $('#resultadoSoporte').text(mensajeError(xhr)); }
    finally { $('#camposSoporte').prop('disabled', false); }
});
async function cargarMias() {
    try {
        const usuario = await solicitar(API.Sesion + '/actual');
        if (usuario.rol !== 'Cliente') return;
        $('#correo_contactoSoporte').val(usuario.correo); $('#nombre_contactoSoporte').val(usuario.nombre);
        const resultado = await solicitar(API.Soporte + '/mios'); $('#misSolicitudes').empty();
        if (resultado.total) $('#tituloMisSolicitudes').prop('hidden', false);
        resultado.datos.forEach(ticket => {
            const tarjeta = $('<div>').addClass('card mb-3').append($('<div>').addClass('card-body').append(
                $('<h3>').addClass('h6').text(ticket.asunto), $('<p>').text('Estado: ' + ticket.estado + ' · ' + ticket._id),
                $('<p>').text(ticket.mensaje), (ticket.seguimiento || []).map(item => $('<p>').text(fecha(item.fecha) + ': ' + item.comentario))));
            $('#misSolicitudes').append(tarjeta);
        });
    } catch (xhr) { if (xhr.status !== 401) console.log('No se pudieron consultar tus solicitudes'); }
}
cargarMias();

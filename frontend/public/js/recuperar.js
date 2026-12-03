import { API } from './confi.js';

$('#formRecuperar').on('submit', function (evento) {
    evento.preventDefault();
    $('#enviarRecuperacion').prop('disabled', true);
    $('#mensajeRecuperacion').text('Procesando solicitud...');
    $.ajax({ type: 'POST', url: API.Sesion + '/recuperar', contentType: 'application/json', data: JSON.stringify({ correo: $('#correo').val() }), success: function (respuesta) { $('#mensajeRecuperacion').text(respuesta.mensaje); }, error: function (xhr) { $('#mensajeRecuperacion').text(xhr.responseJSON?.mensaje || 'No se pudo procesar la solicitud'); }, complete: function () { $('#enviarRecuperacion').prop('disabled', false); } });
});
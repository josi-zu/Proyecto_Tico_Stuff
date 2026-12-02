
import { API } from './confi.js';

const token = new URLSearchParams(location.hash.substring(1)).get('token');
const tokenValido = /^[a-f0-9]{64}$/.test(token || '');
let completado = false;
history.replaceState(null, '', location.pathname);

if (!tokenValido) {
    $('#mensajeRestablecer').text('El enlace de recuperación no es válido');
} else {
    $('#guardarPassword').prop('disabled', false);
}

$('#formRestablecer').on('submit', function (evento) {
    evento.preventDefault();
    if (!tokenValido || completado) return;
    const password = $('#password').val();
    const confirmar = $('#confirmarPassword').val();
    if (password !== confirmar) {
        $('#mensajeRestablecer').text('Las contraseñas no coinciden');
        return;
    }
    if (password.length < 10 || password.length > 128) {
        $('#mensajeRestablecer').text('La contraseña debe tener entre 10 y 128 caracteres');
        return;
    }
    $('#guardarPassword').prop('disabled', true);
    $('#mensajeRestablecer').text('Actualizando contraseña...');
    $.ajax({ type: 'POST', url: API.Sesion + '/restablecer', contentType: 'application/json', data: JSON.stringify({ token, password }), success: function (respuesta) { completado = true; $('#mensajeRestablecer').text(respuesta.mensaje); $('#password, #confirmarPassword').val(''); setTimeout(function () { location.replace('sesion.html'); }, 1500); }, error: function (xhr) { $('#mensajeRestablecer').text(xhr.responseJSON?.mensaje || 'No se pudo actualizar la contraseña'); }, complete: function () { $('#guardarPassword').prop('disabled', completado || !tokenValido); } });
});

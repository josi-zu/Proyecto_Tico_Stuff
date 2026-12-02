import { API } from './confi.js';

$('#formRegistro').on('submit', function (evento) {
    evento.preventDefault();

    $('#mensajeRegistro').text('Registrando usuario...');
    $('#registrar').prop('disabled', true);

    $.ajax({
        type: 'POST',
        url: API.Sesion + '/registro',
        contentType: 'application/json',

        data: JSON.stringify({
            nombre: $('#nombre').val(),
            apellido: $('#apellido').val(),
            correo: $('#correo').val(),
            telefono: $('#telefono').val(),
            password: $('#password').val()
        }),

        success: function (respuesta) {
            $('#mensajeRegistro').text(respuesta.mensaje);
            location.href = 'sesion.html';
        },

        error: function (xhr) {
            $('#mensajeRegistro').text(
                xhr.responseJSON?.mensaje || 'No se pudo realizar el registro'
            );
        },

        complete: function () {
            $('#registrar').prop('disabled', false);
            $('#password').val('');
        }
    });
});
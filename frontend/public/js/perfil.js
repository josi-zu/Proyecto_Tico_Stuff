
import { API } from './confi.js';

function mostrarPerfil(usuario) {
    $('#nombre').val(usuario.nombre);
    $('#apellido').val(usuario.apellido || '');
    $('#correo').val(usuario.correo);
    $('#telefono').val(usuario.telefono || '');
    $('#marcas').val((usuario.preferencias?.marcas_favoritas || []).join(', '));
    $('#categorias').val((usuario.preferencias?.categorias_favoritas || []).join(', '));
}

function convertirLista(valor) {
    return valor.split(',')
        .map(elemento => elemento.trim())
        .filter(elemento => elemento.length > 0);
}

function mostrarError(xhr) {
    if (xhr.status === 401) {
        location.href = 'sesion.html';
        return;
    }

    $('#mensajePerfil').text(
        xhr.responseJSON?.mensaje || 'No se pudo completar la operación'
    );
}

function cargarPerfil() {
    $.ajax({
        type: 'GET',
        url: API.Perfil,

        success: function (usuario) {
            mostrarPerfil(usuario);
            $('#guardarPerfil').prop('disabled', false);
        },

        error: mostrarError
    });
}

$('#formPerfil').on('submit', function (evento) {
    evento.preventDefault();

    $('#guardarPerfil').prop('disabled', true);
    $('#mensajePerfil').text('Guardando cambios...');

    $.ajax({
        type: 'PUT',
        url: API.Perfil,
        contentType: 'application/json',

        data: JSON.stringify({
            nombre: $('#nombre').val(),
            apellido: $('#apellido').val(),
            telefono: $('#telefono').val(),

            preferencias: {
                marcas_favoritas: convertirLista($('#marcas').val()),
                categorias_favoritas: convertirLista($('#categorias').val())
            }
        }),

        success: function (respuesta) {
            mostrarPerfil(respuesta.data);
            $('#mensajePerfil').text(respuesta.mensaje);
        },

        error: mostrarError,

        complete: function () {
            $('#guardarPerfil').prop('disabled', false);
        }
    });
});

cargarPerfil();

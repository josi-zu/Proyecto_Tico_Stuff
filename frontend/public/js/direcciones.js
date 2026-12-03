
import { API } from './confi.js';

let idEdicion = null; let ocupado = false;
const campos = ['nombre_receptor', 'telefono', 'provincia', 'canton', 'distrito', 'direccion_exacta', 'referencia'];

function mostrarError(xhr) {
    if (xhr.status === 401) { location.href = 'sesion.html'; return; }
    $('#mensajeDireccion').text(xhr.responseJSON?.mensaje || 'No se pudo completar la operación');
}

function bloquear(valor) {
    ocupado = valor;
    $('#camposDireccion').prop('disabled', valor); $('#listaDirecciones button').prop('disabled', valor);
}

function limpiarFormulario() {
    idEdicion = null;
    $('#formDireccion')[0].reset(); $('#tituloFormulario').text('Agregar dirección'); $('#guardarDireccion').text('Guardar dirección'); $('#cancelarEdicion').addClass('d-none');
}

function editarDireccion(direccion) {
    if (ocupado) return;
    idEdicion = direccion._id;
    campos.forEach(function (campo) { $('#' + campo).val(direccion[campo] || ''); });
    $('#tituloFormulario').text('Editar dirección'); $('#guardarDireccion').text('Actualizar dirección'); $('#cancelarEdicion').removeClass('d-none');
    document.getElementById('tituloFormulario').scrollIntoView({ behavior: 'smooth' });
}

function mostrarDirecciones(direcciones) {
    const lista = $('#listaDirecciones');
    lista.empty();
    if (direcciones.length === 0) {
        lista.append($('<p>').text('No tienes direcciones registradas.'));
        return;
    }

    direcciones.forEach(function (direccion) {
        const columna = $('<div>').addClass('col-md-6');
        const tarjeta = $('<div>').addClass('card h-100');
        const contenido = $('<div>').addClass('card-body');
        contenido.append($('<h5>').addClass('card-title').text(direccion.nombre_receptor));
        if (direccion.predeterminada) {
            contenido.append($('<span>').addClass('badge bg-success mb-3').text('Predeterminada'));
        }
        contenido.append($('<p>').text(direccion.provincia + ', ' + direccion.canton + ', ' + direccion.distrito));
        contenido.append($('<p>').text(direccion.direccion_exacta));
        contenido.append($('<p>').text(direccion.referencia || ''));
        contenido.append($('<p>').text('Teléfono: ' + direccion.telefono));
        const botones = $('<div>').addClass('d-flex flex-wrap gap-2');
        const editar = $('<button>').attr('type', 'button').addClass('btn btn-outline-light btn-sm').text('Editar').on('click', function () { editarDireccion(direccion); });
        const eliminar = $('<button>').attr('type', 'button').addClass('btn btn-outline-danger btn-sm').text('Eliminar').on('click', function () { eliminarDireccion(direccion._id); });
        botones.append(editar, eliminar);
        if (!direccion.predeterminada) {
            const predeterminada = $('<button>').attr('type', 'button').addClass('btn btn-outline-success btn-sm').text('Hacer predeterminada').on('click', function () { cambiarPredeterminada(direccion._id); });
            botones.append(predeterminada);
        }
        contenido.append(botones); tarjeta.append(contenido); columna.append(tarjeta); lista.append(columna);
    });
}

async function cargarDirecciones() {
    const direcciones = await $.ajax({ type: 'GET', url: API.Direcciones });
    mostrarDirecciones(direcciones);
}

async function ejecutarOperacion(opciones) {
    if (ocupado) return;
    bloquear(true);
    $('#mensajeDireccion').text('Procesando solicitud...');
    try {
        const respuesta = await $.ajax(opciones);
        limpiarFormulario(); $('#mensajeDireccion').text(respuesta.mensaje);
        try {
            await cargarDirecciones();
        } catch (xhr) {
            if (xhr.status === 401) { mostrarError(xhr); } else { $('#mensajeDireccion').text(respuesta.mensaje + '. Actualiza la página para consultar los cambios.'); }
        }
    } catch (xhr) { mostrarError(xhr); } finally { bloquear(false); }
}

$('#formDireccion').on('submit', function (evento) {
    evento.preventDefault();
    const datos = {};
    campos.forEach(function (campo) { datos[campo] = $('#' + campo).val(); });
    ejecutarOperacion({ type: idEdicion ? 'PUT' : 'POST', url: idEdicion ? API.Direcciones + '/' + encodeURIComponent(idEdicion) : API.Direcciones, contentType: 'application/json', data: JSON.stringify(datos) });
});

function cambiarPredeterminada(id) {
    ejecutarOperacion({ type: 'PUT', url: API.Direcciones + '/' + encodeURIComponent(id) + '/predeterminada' });
}

function eliminarDireccion(id) {
    if (ocupado) return;
    if (!confirm('¿Deseas eliminar esta dirección?')) { return; }
    ejecutarOperacion({ type: 'DELETE', url: API.Direcciones + '/' + encodeURIComponent(id) });
}

$('#cancelarEdicion').on('click', limpiarFormulario);

async function iniciar() {
    bloquear(true);
    try {
        await cargarDirecciones();
        bloquear(false);
    } catch (xhr) { mostrarError(xhr); }
}

iniciar();

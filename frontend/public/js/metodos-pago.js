import { API } from './confi.js';
import { solicitar, mensajeError, comprobarSesion } from './comercio.js';
let idEdicion = null;
function limpiar() { idEdicion = null; $('#formMetodo')[0].reset(); $('#tituloMetodo').text('Agregar forma de pago'); }
async function cargar() {
    const metodos = await solicitar(API.MetodosPago + '/admin'); $('#listaMetodos').empty();
    metodos.forEach(metodo => {
        const fila = $('<tr>').append($('<td>').text(metodo.nombre), $('<td>').text(metodo.tipo),
            $('<td>').addClass('ts-instrucciones').text(metodo.instrucciones), $('<td>').text(metodo.requiere_comprobante ? 'Sí' : 'No'), $('<td>').text(metodo.estado));
        fila.append($('<td>').append($('<button>').attr('type', 'button').addClass('btn btn-sm btn-outline-light').text('Editar').on('click', () => {
            idEdicion = metodo._id; $('#tituloMetodo').text('Editar forma de pago');
            ['nombre', 'tipo', 'descripcion', 'instrucciones', 'estado'].forEach(campo => $('#' + campo + 'Metodo').val(metodo[campo] || ''));
            $('#requiereMetodo').prop('checked', metodo.requiere_comprobante);
            document.getElementById('tituloMetodo').scrollIntoView({ behavior: 'smooth' });
        })));
        $('#listaMetodos').append(fila);
    });
    if (!metodos.length) $('#listaMetodos').append('<tr><td colspan="6">Agrega la primera forma de pago.</td></tr>');
}
$('#cancelarMetodo').on('click', limpiar);
$('#formMetodo').on('submit', async evento => {
    evento.preventDefault(); $('#camposMetodo').prop('disabled', true);
    try {
        const datos = {};
        ['nombre', 'tipo', 'descripcion', 'instrucciones', 'estado'].forEach(campo => { datos[campo] = $('#' + campo + 'Metodo').val(); });
        datos.requiere_comprobante = $('#requiereMetodo').prop('checked');
        const respuesta = await solicitar(API.MetodosPago + (idEdicion ? '/' + idEdicion : ''), idEdicion ? 'PUT' : 'POST', datos);
        $('#mensajeMetodos').text(respuesta.mensaje); limpiar(); await cargar();
    } catch (xhr) { $('#mensajeMetodos').text(mensajeError(xhr)); }
    finally { $('#camposMetodo').prop('disabled', false); }
});
(async () => { try { await comprobarSesion('Administrador'); $('#contenidoMetodos').prop('hidden', false); await cargar(); } catch (xhr) { $('#mensajeMetodos').text(mensajeError(xhr)); } })();

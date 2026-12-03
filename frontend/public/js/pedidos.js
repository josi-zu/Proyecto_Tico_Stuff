import { API } from './confi.js';
import { esc } from './utilidades.js';
import { solicitar, mensajeError, moneda, fecha, comprobarSesion } from './comercio.js';
let administrador = false; let pagina = 1; let ocupado = false;
const siguientes = { pendiente: ['confirmado', 'cancelado'], confirmado: ['enviado', 'cancelado'], enviado: ['entregado'], entregado: [], cancelado: [], expirado: [] };

function tarjeta(pedido) {
    const contenedor = $('<article>').addClass('card mb-4'); const cuerpo = $('<div>').addClass('card-body');
    cuerpo.append($('<h2>').addClass('h5 text-break').text(pedido.numero_pedido),
        $('<p>').text('Estado: ' + pedido.estado + ' · ' + fecha(pedido.fecha_pedido)));
    if (pedido.estado === 'pendiente' && pedido.reserva_estado === 'reservado') cuerpo.append($('<p>').addClass('text-warning').text('Reserva hasta: ' + fecha(pedido.reserva_hasta)));
    cuerpo.append($('<ul>').append(pedido.productos.map(item => $('<li>').text(`${item.nombre} · ${item.talla} · ${item.color} · ${item.cantidad} × ${moneda(item.precio_unitario)}`))));
    cuerpo.append($('<p>').addClass('fw-bold').text(`Subtotal: ${moneda(pedido.subtotal)} · Envío: ${moneda(pedido.costo_envio)} · Total: ${moneda(pedido.total)}`));
    const direccion = pedido.direccion_envio;
    if (direccion) cuerpo.append($('<p>').text(`Entrega a ${direccion.nombre_receptor}: ${direccion.provincia}, ${direccion.canton}, ${direccion.distrito}. ${direccion.direccion_exacta}. Tel: ${direccion.telefono}`));
    if (pedido.metodo_pago) cuerpo.append($('<p>').text('Pago: ' + pedido.metodo_pago.nombre), $('<p>').addClass('ts-instrucciones').text(pedido.metodo_pago.instrucciones));
    cuerpo.append($('<p>').text('Referencia de comprobante: ' + (pedido.comprobante || 'Sin registrar')));
    const historial = $('<details>').append($('<summary>').text('Historial del pedido'));
    (pedido.seguimiento || []).forEach(item => historial.append($('<p>').text(`${fecha(item.fecha)} · ${item.estado}: ${item.comentario}`)));
    cuerpo.append(historial);
    if (!administrador && pedido.estado === 'pendiente') {
        const formulario = $('<form>').addClass('mt-3');
        const entrada = $('<input>').attr({ type: 'text', required: true, maxlength: 300, 'aria-label': 'Referencia del comprobante' }).addClass('form-control mb-2').val(pedido.comprobante);
        formulario.append($('<label>').addClass('form-label').text('Referencia o número del comprobante'), entrada,
            $('<button>').attr('type', 'submit').addClass('btn btn-outline-light').text('Registrar comprobante'));
        formulario.on('submit', evento => { evento.preventDefault(); ejecutar(API.Pedidos + '/' + pedido._id + '/comprobante', { comprobante: entrada.val().trim() }); });
        cuerpo.append(formulario);
    }
    if (administrador && siguientes[pedido.estado]?.length) {
        const formulario = $('<form>').addClass('mt-3');
        const estado = $('<select>').attr({ required: true, 'aria-label': 'Nuevo estado del pedido' }).addClass('form-select mb-2');
        siguientes[pedido.estado].forEach(valor => estado.append($('<option>').val(valor).text(valor)));
        const comentario = $('<textarea>').attr({ maxlength: 1000, 'aria-label': 'Comentario del pedido', placeholder: 'Comentario de seguimiento (opcional)' }).addClass('form-control mb-2');
        formulario.append($('<label>').addClass('form-label').text('Actualizar estado'), estado, comentario,
            $('<button>').attr('type', 'submit').addClass('btn btn-primary').text('Actualizar pedido'));
        formulario.on('submit', evento => { evento.preventDefault(); ejecutar(API.Pedidos + '/' + pedido._id + '/estado', { estado: estado.val(), estado_esperado: pedido.estado, comentario: comentario.val() }); });
        if (pedido.reserva_estado === 'sin_control' || !pedido.reserva_estado) cuerpo.append($('<p>').addClass('small text-secondary').text('Pedido anterior al control de reservas: actualizar su estado no modifica inventario.'));
        cuerpo.append(formulario);
    }
    return contenedor.append(cuerpo);
}
async function cargar() {
    const parametros = new URLSearchParams({ pagina });
    if ($('#estadoPedido').val()) parametros.set('estado', $('#estadoPedido').val());
    const resultado = await solicitar(API.Pedidos + '?' + parametros);
    $('#listaPedidos').empty(); resultado.datos.forEach(pedido => $('#listaPedidos').append(tarjeta(pedido)));
    if (!resultado.datos.length) $('#listaPedidos').append($('<p>').text('No hay pedidos para mostrar.'));
    $('#paginaPedidos').text(`Página ${pagina} · ${resultado.total} pedidos`);
    $('#anteriorPedidos').prop('disabled', pagina <= 1); $('#siguientePedidos').prop('disabled', pagina * resultado.por_pagina >= resultado.total);
}
async function ejecutar(url, datos) {
    if (ocupado) return; ocupado = true; $('#listaPedidos button').prop('disabled', true);
    try { const resultado = await solicitar(url, 'PATCH', datos); $('#mensajePedidos').text(resultado.mensaje); }
    catch (xhr) { $('#mensajePedidos').text(mensajeError(xhr)); }
    finally { ocupado = false; try { await cargar(); } catch (xhr) { $('#mensajePedidos').text(mensajeError(xhr)); } }
}
$('#filtroPedidos').on('submit', async evento => { evento.preventDefault(); pagina = 1; try { await cargar(); } catch (xhr) { $('#mensajePedidos').text(mensajeError(xhr)); } });
$('#anteriorPedidos').on('click', async () => { if (pagina > 1) pagina--; try { await cargar(); } catch (xhr) { $('#mensajePedidos').text(mensajeError(xhr)); } });
$('#siguientePedidos').on('click', async () => { pagina++; try { await cargar(); } catch (xhr) { $('#mensajePedidos').text(mensajeError(xhr)); } });
(async () => {
    try {
        const usuario = await comprobarSesion(); administrador = usuario.rol === 'Administrador';
        $('#tituloPedidos').text(administrador ? 'Administrar pedidos' : 'Mis pedidos');
        $('#contenidoPedidos').prop('hidden', false); await cargar();
        if (new URLSearchParams(location.search).has('id')) $('#mensajePedidos').text('Pedido registrado. Revisa las instrucciones de pago y el vencimiento de tu reserva.');
    } catch (xhr) { $('#mensajePedidos').text(mensajeError(xhr)); }
})();

import { API } from './confi.js';
import { esc } from './utilidades.js';
import { solicitar, mensajeError, moneda, comprobarSesion, leerCarrito, guardarCarrito } from './comercio.js';
let variantes = []; let productos = []; let metodos = []; let carrito = leerCarrito(); let costo = 0;

function renderizarCarrito() {
    guardarCarrito(carrito);
    $('#lineasCompra').empty();
    let subtotal = 0;
    carrito.forEach(linea => {
        const variante = variantes.find(item => item._id === linea.inventario_id);
        const producto = productos.find(item => item._id === (variante?.producto_id?._id || variante?.producto_id));
        const importe = Number(producto?.precio || 0) * linea.cantidad;
        subtotal += importe;
        const fila = $('<tr>').append($('<td>').text(producto?.nombre || 'Producto no disponible'),
            $('<td>').text(variante ? variante.talla + ' · ' + variante.color : 'Variante no disponible'),
            $('<td>').text(linea.cantidad), $('<td>').text(moneda(importe)));
        const quitar = $('<button>').attr({ type: 'button', 'aria-label': 'Quitar ' + (producto?.nombre || 'producto') }).addClass('btn btn-sm btn-outline-danger').text('Quitar');
        quitar.on('click', () => { carrito = carrito.filter(item => item.inventario_id !== linea.inventario_id); renderizarCarrito(); });
        fila.append($('<td>').append(quitar)); $('#lineasCompra').append(fila);
    });
    if (!carrito.length) $('#lineasCompra').append('<tr><td colspan="5">Tu compra está vacía. Selecciona una talla y color.</td></tr>');
    $('#subtotalCompra').text(moneda(subtotal)); $('#envioCompra').text(moneda(carrito.length ? costo : 0)); $('#totalCompra').text(moneda(subtotal + (carrito.length ? costo : 0)));
    $('#confirmarCompra').prop('disabled', !carrito.length || !$('#direccionCompra').val() || !$('#metodoCompra').val());
}
function mostrarMetodo() {
    const metodo = metodos.find(item => item._id === $('#metodoCompra').val());
    $('#instruccionesPago').text(metodo?.instrucciones || 'Selecciona un método de pago');
    $('#requisitoPago').text(!metodo ? '' : metodo.requiere_comprobante ? 'Este método requiere una referencia del comprobante. Puedes registrarla ahora o en Mis pedidos antes de que venza la reserva.' : 'Este método no requiere comprobante.');
    renderizarCarrito();
}
async function iniciar() {
    try {
        await comprobarSesion('Cliente');
        [variantes, productos, metodos] = await Promise.all([solicitar(API.Inventario), solicitar(API.Productos + '?estado=visible'), solicitar(API.MetodosPago)]);
        const [direcciones, configuracion] = await Promise.all([solicitar(API.Direcciones), solicitar(API.Pedidos + '/configuracion')]);
        costo = Number(configuracion.costo_envio);
        $('#duracionReserva').text(configuracion.reserva_minutos + ' minutos');
        variantes.forEach(variante => {
            const producto = productos.find(item => item._id === (variante.producto_id?._id || variante.producto_id));
            if (producto && variante.cantidad_disponible > 0) $('#varianteCompra').append($('<option>').val(variante._id).text(`${producto.nombre} · ${variante.talla} · ${variante.color} · ${moneda(producto.precio)} · ${variante.cantidad_disponible} disponibles`));
        });
        const seleccionada = new URLSearchParams(location.search).get('variante');
        if (seleccionada) $('#varianteCompra').val(seleccionada);
        direcciones.forEach(direccion => $('#direccionCompra').append($('<option>').val(direccion._id).text(`${direccion.nombre_receptor} · ${direccion.provincia}, ${direccion.canton} · ${direccion.direccion_exacta}`).prop('selected', direccion.predeterminada)));
        metodos.forEach(metodo => $('#metodoCompra').append($('<option>').val(metodo._id).text(metodo.nombre)));
        $('#contenidoCompra').prop('hidden', false);
        $('#mensajeCompra').text(!direcciones.length ? 'Agrega una dirección antes de generar el pedido.' : !metodos.length ? 'No hay formas de pago activas. Contacta a la tienda.' : '');
        mostrarMetodo();
    } catch (xhr) { $('#mensajeCompra').text(mensajeError(xhr)); }
}
$('#agregarCompra').on('submit', function (evento) {
    evento.preventDefault();
    const variante = variantes.find(item => item._id === $('#varianteCompra').val());
    const cantidad = Number($('#cantidadCompra').val());
    const existente = carrito.find(item => item.inventario_id === variante?._id);
    const total = cantidad + (existente?.cantidad || 0);
    if (!variante || !Number.isInteger(cantidad) || cantidad < 1 || total > 99 || total > variante.cantidad_disponible || (!existente && carrito.length >= 20)) {
        $('#mensajeCompra').text('Revisa la cantidad y las unidades disponibles. Máximo 20 variantes y 99 unidades por variante.'); return;
    }
    if (existente) existente.cantidad = total;
    else carrito.push({ inventario_id: variante._id, cantidad });
    $('#mensajeCompra').text('Variante agregada a tu compra'); renderizarCarrito();
});
$('#metodoCompra').on('change', mostrarMetodo);
$('#direccionCompra').on('change', renderizarCarrito);
$('#formCompra').on('submit', async function (evento) {
    evento.preventDefault(); if (!carrito.length) return;
    $('#contenidoCompra button, #contenidoCompra fieldset').prop('disabled', true); $('#mensajeCompra').text('Reservando productos y generando el pedido...');
    try {
        const datos = { productos: carrito, direccion_envio_id: $('#direccionCompra').val(), metodo_pago_id: $('#metodoCompra').val() };
        const firma = JSON.stringify(datos);
        let intento;
        try { intento = JSON.parse(sessionStorage.getItem('tico_intento_compra') || 'null'); } catch { intento = null; }
        if (!intento || intento.firma !== firma) intento = { firma, clave: crypto.randomUUID() };
        sessionStorage.setItem('tico_intento_compra', JSON.stringify(intento));
        const respuesta = await solicitar(API.Pedidos, 'POST', { ...datos, clave_compra: intento.clave, comprobante: $('#comprobanteCompra').val().trim() });
        guardarCarrito([]); sessionStorage.removeItem('tico_intento_compra');
        location.href = 'pedidos.html?id=' + encodeURIComponent(respuesta.data._id);
    } catch (xhr) {
        $('#mensajeCompra').text(mensajeError(xhr) + (xhr.status === 0 ? '. Antes de repetir, revisa Mis pedidos.' : ''));
        $('#contenidoCompra button, #contenidoCompra fieldset').prop('disabled', false);
        renderizarCarrito();
    }
});
iniciar();

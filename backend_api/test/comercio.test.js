const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const nombreBD = 'TicoStuff_Comercio_Pruebas_' + randomUUID().replaceAll('-', '');
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/' + nombreBD;
process.env.COSTO_ENVIO = '2500'; process.env.RESERVA_MINUTOS = '30';
const configurar = require('../scripts/configurarBD');
const app = require('../app');
const Usuario = require('../models/Usuario');
const Rol = require('../models/RolPermiso');
const Categoria = require('../models/Categoria');
const Drop = require('../models/Drop');
const Producto = require('../models/Producto');
const Inventario = require('../models/Inventario');
const Direccion = require('../models/DireccionEnvio');
const Metodo = require('../models/MetodoPago');
const Pedido = require('../models/Pedido');
const Soporte = require('../models/ContactoSoporte');
const Notificacion = require('../models/HistorialNotificacion');
const Bitacora = require('../models/BitacoraAuditoria');
const { crearHash } = require('../services/password');
const { vencerReservas } = require('../services/pedidos');

test('Integrante 5: compra, pagos, soporte y notificaciones en MongoDB temporal', async t => {
    let servidor;
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    t.after(async () => {
        if (servidor) await new Promise(resolve => servidor.close(resolve));
        assert.equal(mongoose.connection.name, nombreBD);
        await mongoose.connection.dropDatabase(); await mongoose.disconnect();
    });
    await configurar();
    const rolAdmin = await Rol.findOne({ nombre_rol: 'Administrador' });
    const rolCliente = await Rol.findOne({ nombre_rol: 'Cliente' });
    const password = 'Compra-Prueba-12345'; const hash = await crearHash(password);
    const [admin, ana, bea] = await Usuario.create([
        { nombre: 'Admin', correo: 'admin@pruebas.example', rol_id: rolAdmin._id, password_hash: hash },
        { nombre: 'Ana', correo: 'ana@pruebas.example', rol_id: rolCliente._id, password_hash: hash },
        { nombre: 'Bea', correo: 'bea@pruebas.example', rol_id: rolCliente._id, password_hash: hash }
    ]);
    const datosDireccion = { nombre_receptor: 'Ana', telefono: '8888-1111', provincia: 'San José', canton: 'Central', distrito: 'Carmen', direccion_exacta: 'Dirección de prueba' };
    const direccion = await Direccion.create({ ...datosDireccion, usuario_id: ana._id });
    const otraDireccion = await Direccion.create({ ...datosDireccion, usuario_id: bea._id });
    const categoria = await Categoria.create({ nombre: 'Prueba', slug: 'prueba' });
    const drop = await Drop.create({ nombre: 'Prueba', fecha_lanzamiento: new Date() });
    let secuencia = 0;
    async function variante(cantidad = 5, precio = '1000.25') {
        const producto = await Producto.create({ nombre: 'Camiseta prueba ' + ++secuencia, marca: 'Nike', precio, categoria_id: categoria._id, drop_id: drop._id });
        return Inventario.create({ producto_id: producto._id, sku: 'PRUEBA-' + secuencia, talla: 'M', color: 'Negro', cantidad_disponible: cantidad });
    }
    servidor = app.listen(0, '127.0.0.1'); await new Promise(resolve => servidor.once('listening', resolve));
    const base = 'http://127.0.0.1:' + servidor.address().port;
    async function pedir(ruta, metodo = 'GET', datos, cookie) {
        const respuesta = await fetch(base + ruta, { method: metodo,
            headers: { ...(datos === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}) },
            body: datos === undefined ? undefined : JSON.stringify(datos) });
        const contenido = await respuesta.text(); let cuerpo;
        try { cuerpo = JSON.parse(contenido); } catch { cuerpo = contenido; }
        return { estado: respuesta.status, cuerpo, headers: respuesta.headers };
    }
    async function login(usuario) {
        const respuesta = await pedir('/api/sesion/login', 'POST', { correo: usuario.correo, password });
        assert.equal(respuesta.estado, 200);
        return respuesta.headers.getSetCookie().find(item => /^tico_sesion=[a-f0-9]{64};/.test(item)).split(';')[0];
    }
    const cookieAdmin = await login(admin); const cookieAna = await login(ana); const cookieBea = await login(bea);
    let metodo;
    const datosMetodo = { nombre: 'SINPE de prueba', tipo: 'transferencia', descripcion: 'Prueba', instrucciones: 'Transferir al número de la tienda', requiere_comprobante: true, estado: 'activo' };
    function compra(variante, opciones = {}) {
        return { clave_compra: randomUUID(), direccion_envio_id: String(direccion._id), metodo_pago_id: String(metodo._id),
            productos: [{ inventario_id: String(variante._id), cantidad: 1 }], ...opciones };
    }
    const crear = datos => pedir('/api/pedidos', 'POST', datos, cookieAna);
    async function cambiar(id, estado, anterior) {
        return pedir('/api/pedidos/' + id + '/estado', 'PATCH', { estado, estado_esperado: anterior, comentario: 'Seguimiento de prueba' }, cookieAdmin);
    }
    async function stock(id, disponible, reservada) {
        const registro = await Inventario.findById(id);
        assert.equal(registro.cantidad_disponible, disponible); assert.equal(registro.cantidad_reservada, reservada);
    }

    await t.test('Mantenimiento de pagos protegido; desactivar conserva los datos', async () => {
        assert.equal((await pedir('/api/metodos-pago', 'POST', datosMetodo)).estado, 401);
        assert.equal((await pedir('/api/metodos-pago', 'POST', datosMetodo, cookieAna)).estado, 403);
        assert.equal((await pedir('/api/metodos-pago', 'POST', { ...datosMetodo, requiere_comprobante: 'false' }, cookieAdmin)).estado, 400);
        const resultado = await pedir('/api/metodos-pago', 'POST', datosMetodo, cookieAdmin);
        assert.equal(resultado.estado, 201, JSON.stringify(resultado.cuerpo)); metodo = resultado.cuerpo.data;
        assert.equal((await pedir('/api/metodos-pago')).cuerpo.length, 1);
        assert.ok(await Bitacora.exists({ coleccion: 'metodos_pago', accion: 'crear', documento_id: metodo._id }));
        assert.equal((await pedir('/api/metodos-pago/' + metodo._id, 'PUT', { ...datosMetodo, estado: 'inactivo' }, cookieAdmin)).estado, 200);
        assert.equal((await pedir('/api/metodos-pago')).cuerpo.length, 0);
        const v = await variante(); assert.equal((await crear(compra(v))).estado, 400); await stock(v._id, 5, 0);
        assert.equal((await pedir('/api/metodos-pago/' + metodo._id, 'PUT', datosMetodo, cookieAdmin)).estado, 200);
        assert.equal((await pedir('/api/metodos-pago/' + metodo._id, 'DELETE', undefined, cookieAdmin)).estado, 404);
    });

    let pedidoPrincipal;
    await t.test('Compra calcula importes exactos en servidor y reserva sin duplicar reintentos', async () => {
        const v = await variante(); const datos = compra(v, { subtotal: 1, total: 1, usuario_id: bea._id });
        datos.productos[0].precio_unitario = 1;
        const resultado = await crear(datos); assert.equal(resultado.estado, 201, JSON.stringify(resultado.cuerpo));
        pedidoPrincipal = resultado.cuerpo.data;
        assert.equal(pedidoPrincipal.estado, 'pendiente'); assert.equal(pedidoPrincipal.usuario_id, String(ana._id));
        assert.equal(pedidoPrincipal.total.$numberDecimal, '3500.25'); assert.equal(pedidoPrincipal.subtotal.$numberDecimal, '1000.25');
        assert.equal(pedidoPrincipal.metodo_pago.requiere_comprobante, true);
        assert.equal(pedidoPrincipal.direccion_envio.direccion_exacta, datosDireccion.direccion_exacta);
        await stock(v._id, 4, 1);
        const repetido = await crear(datos); assert.equal(repetido.estado, 200); assert.equal(repetido.cuerpo.data._id, pedidoPrincipal._id);
        assert.equal(await Notificacion.countDocuments({ pedido_id: pedidoPrincipal._id }), 1); await stock(v._id, 4, 1);
        assert.equal((await crear({ ...datos, productos: [{ inventario_id: String(v._id), cantidad: 2 }] })).estado, 409);
        assert.equal((await pedir('/api/pedidos/' + pedidoPrincipal._id, 'GET', undefined, cookieBea)).estado, 404);
        assert.equal((await pedir('/api/pedidos', 'GET', undefined, cookieBea)).cuerpo.total, 0);
        assert.equal((await pedir('/api/pedidos/' + pedidoPrincipal._id + '/comprobante', 'PATCH', { comprobante: 'Otro' }, cookieBea)).estado, 404);
        assert.equal((await pedir('/api/pedidos/' + pedidoPrincipal._id + '/estado', 'PATCH', { estado: 'confirmado', estado_esperado: 'pendiente' }, cookieAna)).estado, 403);
        const otrosAvisos = await pedir('/api/notificaciones?pedido_id=' + pedidoPrincipal._id, 'GET', undefined, cookieBea);
        assert.equal(otrosAvisos.cuerpo.total, 0);
    });

    await t.test('Cantidades, direcciones ajenas, variantes repetidas y productos ocultos se rechazan', async () => {
        const v = await variante();
        const casos = [
            compra(v, { direccion_envio_id: String(otraDireccion._id) }),
            compra(v, { productos: [] }), compra(v, { productos: [{ inventario_id: String(v._id), cantidad: 0 }] }),
            compra(v, { productos: [{ inventario_id: String(v._id), cantidad: 1.5 }] }),
            compra(v, { productos: [{ inventario_id: String(v._id), cantidad: 100 }] }),
            compra(v, { productos: [{ inventario_id: { $ne: null }, cantidad: 1 }] }),
            compra(v, { productos: [{ inventario_id: String(v._id), cantidad: 1 }, { inventario_id: String(v._id), cantidad: 1 }] })
        ];
        for (const datos of casos) assert.equal((await crear(datos)).estado, 400);
        await Producto.updateOne({ _id: v.producto_id }, { $set: { estado_publicacion: 'oculto' } });
        assert.equal((await crear(compra(v))).estado, 409); await stock(v._id, 5, 0);
    });

    await t.test('Dos compras concurrentes no sobre venden la última unidad', async () => {
        const v = await variante(1);
        const resultados = await Promise.all([crear(compra(v)), crear(compra(v))]);
        assert.deepEqual(resultados.map(item => item.estado).sort(), [201, 409]);
        await stock(v._id, 0, 1);
        const otra = await variante(1); const mismaCompra = compra(otra);
        const repetidos = await Promise.all([crear(mismaCompra), crear(mismaCompra)]);
        assert.deepEqual(repetidos.map(item => item.estado).sort(), [200, 201]);
        assert.equal(repetidos[0].cuerpo.data._id, repetidos[1].cuerpo.data._id);
        await stock(otra._id, 0, 1);
    });

    await t.test('Pago con comprobante, confirmación, envío y entrega mantienen inventario e historial', async () => {
        assert.equal((await cambiar(pedidoPrincipal._id, 'confirmado', 'pendiente')).estado, 400);
        assert.equal((await pedir('/api/pedidos/' + pedidoPrincipal._id + '/comprobante', 'PATCH', { comprobante: 'SINPE-123456' }, cookieAna)).estado, 200);
        // La decisión de comprobante se conserva aunque se edite el método después.
        await pedir('/api/metodos-pago/' + metodo._id, 'PUT', { ...datosMetodo, instrucciones: 'Nueva instrucción' }, cookieAdmin);
        const confirmacion = await cambiar(pedidoPrincipal._id, 'confirmado', 'pendiente'); assert.equal(confirmacion.estado, 200);
        const idInventario = pedidoPrincipal.productos[0].inventario_id; await stock(idInventario, 4, 0);
        assert.equal(confirmacion.cuerpo.data.metodo_pago.instrucciones, datosMetodo.instrucciones);
        assert.equal((await cambiar(pedidoPrincipal._id, 'confirmado', 'pendiente')).estado, 409); await stock(idInventario, 4, 0);
        assert.equal((await cambiar(pedidoPrincipal._id, 'enviado', 'confirmado')).estado, 200);
        assert.equal((await cambiar(pedidoPrincipal._id, 'entregado', 'enviado')).estado, 200);
        assert.equal((await cambiar(pedidoPrincipal._id, 'cancelado', 'entregado')).estado, 409);
        const final = await Pedido.findById(pedidoPrincipal._id); assert.equal(final.seguimiento.length, 5);
        assert.equal(await Notificacion.countDocuments({ pedido_id: final._id }), 5);
        assert.ok(await Bitacora.exists({ coleccion: 'pedidos', documento_id: final._id })); await stock(idInventario, 4, 0);
    });

    await t.test('Cancelación pendiente y confirmada devuelven unidades exactamente una vez', async () => {
        for (const confirmar of [false, true]) {
            const v = await variante(2); const creado = await crear(compra(v, { comprobante: 'REF-321' }));
            const id = creado.cuerpo.data._id; if (confirmar) assert.equal((await cambiar(id, 'confirmado', 'pendiente')).estado, 200);
            const anterior = confirmar ? 'confirmado' : 'pendiente';
            assert.equal((await cambiar(id, 'cancelado', anterior)).estado, 200); await stock(v._id, 2, 0);
            assert.equal((await cambiar(id, 'cancelado', anterior)).estado, 409); await stock(v._id, 2, 0);
        }
    });

    await t.test('Vencer una reserva libera stock y bloquea el comprobante y la confirmación', async () => {
        const v = await variante(1); const creado = await crear(compra(v)); const id = creado.cuerpo.data._id;
        await Pedido.updateOne({ _id: id }, { $set: { reserva_hasta: new Date(Date.now() - 1000) } });
        await vencerReservas(); await vencerReservas(); await stock(v._id, 1, 0);
        assert.equal((await Pedido.findById(id)).estado, 'expirado');
        assert.equal((await cambiar(id, 'confirmado', 'pendiente')).estado, 409);
        assert.equal((await pedir('/api/pedidos/' + id + '/comprobante', 'PATCH', { comprobante: 'TARDE' }, cookieAna)).estado, 409);
        assert.equal(await Notificacion.countDocuments({ pedido_id: id }), 2);
    });

    await t.test('Fallo parcial de reserva o notificación compensa stock y no deja pedidos falsos', async () => {
        const a = await variante(2); const b = await variante(2); const cantidadAntes = await Pedido.countDocuments();
        const original = Inventario.updateOne;
        Inventario.updateOne = function (filtro, cambio, ...resto) {
            if (String(filtro._id) === String(b._id) && cambio.$inc?.cantidad_disponible < 0) return Promise.resolve({ modifiedCount: 0 });
            return original.call(this, filtro, cambio, ...resto);
        };
        try {
            assert.equal((await crear(compra(a, { productos: [{ inventario_id: String(a._id), cantidad: 1 }, { inventario_id: String(b._id), cantidad: 1 }] }))).estado, 409);
        } finally { Inventario.updateOne = original; }
        await stock(a._id, 2, 0); await stock(b._id, 2, 0);
        const crearAviso = Notificacion.create; Notificacion.create = async () => { throw new Error('Fallo controlado de registro'); };
        try { assert.equal((await crear(compra(a))).estado, 500); } finally { Notificacion.create = crearAviso; }
        await stock(a._id, 2, 0); assert.equal(await Pedido.countDocuments(), cantidadAntes);
        const guardarPedido = Pedido.prototype.save;
        const avisosAntes = await Notificacion.countDocuments();
        Pedido.prototype.save = async () => { throw new Error('Fallo controlado al guardar pedido'); };
        try { assert.equal((await crear(compra(a))).estado, 500); } finally { Pedido.prototype.save = guardarPedido; }
        await stock(a._id, 2, 0);
        assert.equal(await Pedido.countDocuments(), cantidadAntes);
        assert.equal(await Notificacion.countDocuments(), avisosAntes);
        const creado = await crear(compra(a, { comprobante: 'REF' })); const id = creado.cuerpo.data._id;
        Notificacion.create = async () => { throw new Error('Fallo controlado de registro'); };
        try { assert.equal((await cambiar(id, 'confirmado', 'pendiente')).estado, 500); } finally { Notificacion.create = crearAviso; }
        assert.equal((await Pedido.findById(id)).estado, 'pendiente'); await stock(a._id, 1, 1);
    });

    await t.test('El administrador no puede borrar una variante reservada ni falsear sus reservas', async () => {
        const v = await variante(2); await crear(compra(v));
        assert.equal((await pedir('/api/inventario/' + v._id, 'DELETE', undefined, cookieAdmin)).estado, 409);
        assert.equal((await pedir('/api/inventario/' + v._id, 'PUT', { cantidad_reservada: 0 }, cookieAdmin)).estado, 409);
        assert.equal((await pedir('/api/inventario/' + v._id, 'PUT', { talla: 'L' }, cookieAdmin)).estado, 409); await stock(v._id, 1, 1);
    });

    let ticket;
    await t.test('Formulario público fuerza Pendiente y genera el aviso sin aceptar una identidad inventada', async () => {
        const datos = { nombre_contacto: 'Visitante', correo_contacto: 'visita@pruebas.example', tipo_solicitud: 'producto', asunto: 'Consulta', mensaje: '¿Hay otra talla?', estado: 'resuelta', usuario_id: admin._id };
        const respuesta = await pedir('/api/soporte', 'POST', datos); assert.equal(respuesta.estado, 201, JSON.stringify(respuesta.cuerpo));
        ticket = await Soporte.findById(respuesta.cuerpo.data._id);
        assert.equal(ticket.estado, 'pendiente'); assert.equal(ticket.usuario_id, null); assert.equal(ticket.seguimiento.length, 0);
        const aviso = await Notificacion.findOne({ soporte_id: ticket._id }); assert.equal(aviso.canal, 'sistema'); assert.equal(aviso.estado, 'generado');
        assert.equal((await pedir('/api/soporte')).estado, 401);
        assert.equal((await pedir('/api/soporte', 'GET', undefined, cookieAna)).estado, 403);
        assert.equal((await pedir('/api/soporte', 'POST', { ...datos, correo_contacto: 'invalido' })).estado, 400);
        const personal = await pedir('/api/soporte', 'POST', datos, cookieAna); assert.equal(personal.estado, 201);
        assert.equal((await pedir('/api/soporte/mios', 'GET', undefined, cookieAna)).cuerpo.total, 1);
        assert.equal((await pedir('/api/soporte/mios', 'GET', undefined, cookieBea)).cuerpo.total, 0);
    });

    await t.test('Seguimiento administrativo conserva solicitudes resueltas, comentarios y notificaciones', async () => {
        for (const estado of ['en_proceso', 'resuelta']) {
            const respuesta = await pedir('/api/soporte/' + ticket._id + '/seguimiento', 'PATCH', { estado, comentario: 'Respuesta: ' + estado }, cookieAdmin);
            assert.equal(respuesta.estado, 200, JSON.stringify(respuesta.cuerpo));
        }
        assert.equal((await pedir('/api/soporte/' + ticket._id, 'DELETE', undefined, cookieAdmin)).estado, 404);
        assert.equal((await pedir('/api/soporte/' + ticket._id + '/seguimiento', 'PATCH', { estado: 'pendiente', comentario: 'Reabrir' }, cookieAdmin)).estado, 409);
        assert.equal((await pedir('/api/soporte/' + ticket._id + '/seguimiento', 'PATCH', { estado: 'resuelta', comentario: 'Intento de cliente' }, cookieAna)).estado, 403);
        const final = await Soporte.findById(ticket._id); assert.equal(final.estado, 'resuelta'); assert.equal(final.seguimiento.length, 2);
        assert.equal(await Notificacion.countDocuments({ soporte_id: ticket._id }), 3);
        assert.equal((await pedir('/api/soporte?estado=resuelta', 'GET', undefined, cookieAdmin)).cuerpo.total, 1);
        const avisos = await pedir('/api/notificaciones?soporte_id=' + ticket._id, 'GET', undefined, cookieAdmin); assert.equal(avisos.cuerpo.total, 3);
        assert.equal((await pedir('/api/notificaciones')).estado, 401);
        assert.equal((await pedir('/api/notificaciones?pagina=-1', 'GET', undefined, cookieAdmin)).estado, 400);
    });
});

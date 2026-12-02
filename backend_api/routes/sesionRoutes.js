const express = require('express');
const Usuario = require('../models/Usuario');
const RolPermiso = require('../models/RolPermiso');
const { crearHash, verificarPassword } = require('../services/password');
const {autenticar,crearSesion,cerrarSesion,invalidarSesionesUsuario} = require('../middleware/autenticacion');
const { randomBytes, createHash } = require('node:crypto');
const { enviarRecuperacion } = require('../services/correo');
const router = express.Router();
const intentos = new Map(); const VENTANA = 15 * 60 * 1000;

function datosPublicos(usuario) {
    return { _id: usuario._id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol_id.nombre_rol, permisos: usuario.rol_id.permisos };
}


router.post('/registro', async (req, res, next) => {
    try {
        const { nombre, apellido, correo, telefono, password } = req.body || {};
        if (typeof nombre !== 'string' || !nombre.trim() || nombre.length > 100 || typeof correo !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim()) || correo.length > 254 || typeof password !== 'string' || password.length < 10 || password.length > 128) {
            return res.status(400).json({ mensaje: 'Ingresa un nombre, correo y contraseña válidos' });
        }
        if ((apellido !== undefined && (typeof apellido !== 'string' || apellido.length > 100)) || (telefono !== undefined && (typeof telefono !== 'string' || telefono.length > 25))) {
            return res.status(400).json({ mensaje: 'Apellido o teléfono inválido' });
        }
        const correoNormalizado = correo.trim().toLowerCase();
        const usuarioExistente = await Usuario.findOne({ correo: correoNormalizado });
        if (usuarioExistente) { return res.status(409).json({ mensaje: 'El correo ya está registrado' }); }
        const rol = await RolPermiso.findOne({ nombre_rol: 'Cliente', estado: 'activo' });
        if (!rol) { return res.status(503).json({ mensaje: 'El registro no está disponible' }); }
        const passwordHash = await crearHash(password);
        await Usuario.create({ nombre: nombre.trim(), apellido: apellido?.trim(), correo: correoNormalizado, telefono: telefono?.trim(), password_hash: passwordHash, rol_id: rol._id, estado: 'activo' });
        return res.status(201).json({ mensaje: 'Usuario registrado correctamente' });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ mensaje: 'El correo ya está registrado' });
        }
        next(error);
    }
});


router.post('/login', async (req, res, next) => {
    try {
        const { correo, password } = req.body || {};
        if (typeof correo !== 'string' || typeof password !== 'string' || correo.length > 254 || password.length > 128) {
            return res.status(400).json({ mensaje: 'Ingresa correo y contraseña válidos' });
        }
        for (const [ip, valor] of intentos) {
            if (valor.vence <= Date.now()) { intentos.delete(ip); }
        }
        const control = intentos.get(req.ip) || { cantidad: 0, vence: Date.now() + VENTANA };
        if (control.cantidad >= 10 || intentos.size >= 10000) {
            return res.status(429).json({ mensaje: 'Demasiados intentos. Intenta en 15 minutos' });
        }
        control.cantidad++;
        intentos.set(req.ip, control);
        const usuario = await Usuario.findOne({ correo: correo.trim().toLowerCase() }).select('+password_hash').populate('rol_id');
        if (!usuario || usuario.estado !== 'activo' || !usuario.rol_id || usuario.rol_id.estado !== 'activo' || !await verificarPassword(password, usuario.password_hash)) {
            return res.status(401).json({ mensaje: 'Correo o contraseña incorrectos' });
        }
        intentos.delete(req.ip);
        crearSesion(req, res, usuario._id);
        res.json(datosPublicos(usuario));
    } catch (error) {
        next(error);
    }
});


router.get('/actual', autenticar, (req, res) => {
    res.json(datosPublicos(req.usuario));
});

router.post('/logout', (req, res) => {
    cerrarSesion(req, res);
    res.json({ mensaje: 'Sesión cerrada' });
});

const intentosRecuperacion = new Map();
const DURACION_RECUPERACION = 15 * 60 * 1000;

function limitarRecuperacion(tipo, ip, maximo) {
    const ahora = Date.now();
    for (const [clave, datos] of intentosRecuperacion) {
        if (datos.vence <= ahora) { intentosRecuperacion.delete(clave); }
    }
    const clave = tipo + ':' + ip;
    const datos = intentosRecuperacion.get(clave) || { cantidad: 0, vence: ahora + DURACION_RECUPERACION };
    if (datos.cantidad >= maximo || intentosRecuperacion.size >= 10000) { return false; }
    datos.cantidad++;
    intentosRecuperacion.set(clave, datos);
    return true;
}

function hashToken(token) {
    return createHash('sha256').update(token).digest('hex');
}


router.post('/recuperar', async (req, res, next) => {
    try {
        const { correo } = req.body || {};
        if (typeof correo !== 'string' || correo.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) {
            return res.status(400).json({ mensaje: 'Ingresa un correo válido' });
        }
        if (!limitarRecuperacion('solicitud', req.ip, 5)) {
            return res.status(429).json({ mensaje: 'Demasiadas solicitudes. Intenta más tarde' });
        }
        const token = randomBytes(32).toString('hex');
        const usuario = await Usuario.findOneAndUpdate({ correo: correo.trim().toLowerCase(), estado: 'activo' }, { $set: { recuperacion_hash: hashToken(token), recuperacion_vence: new Date(Date.now() + DURACION_RECUPERACION) } }, { new: true }).select('correo');
        if (usuario) {
            try {
                await enviarRecuperacion(usuario.correo, token);
            } catch (error) {
                console.error('No se pudo enviar el correo de recuperación');
            }
        }
        res.status(200).json({ mensaje: 'Si el correo está registrado, recibirás un enlace de recuperación' });
    } catch (error) { next(error); }
});


router.post('/restablecer', async (req, res, next) => {
    try {
        const { token, password } = req.body || {};
        if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof password !== 'string' || password.length < 10 || password.length > 128) {
            return res.status(400).json({ mensaje: 'Token o contraseña inválidos' });
        }
        if (!limitarRecuperacion('cambio', req.ip, 10)) {
            return res.status(429).json({ mensaje: 'Demasiados intentos. Intenta más tarde' });
        }
        const passwordHash = await crearHash(password);
        const usuario = await Usuario.findOneAndUpdate({ recuperacion_hash: hashToken(token), recuperacion_vence: { $gt: new Date() }, estado: 'activo' }, { $set: { password_hash: passwordHash }, $unset: { recuperacion_hash: '', recuperacion_vence: '' } }, { new: true, runValidators: true }).select('_id');
        if (!usuario) {
            return res.status(400).json({ mensaje: 'El enlace es inválido o ha vencido' });
        }
        invalidarSesionesUsuario(usuario._id);
        res.json({ mensaje: 'Contraseña actualizada correctamente' });
    } catch (error) { next(error); }
});

module.exports = router;
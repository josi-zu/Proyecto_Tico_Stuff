const express = require('express');
const Usuario = require('../models/Usuario');
const RolPermiso = require('../models/RolPermiso');
const { crearHash, verificarPassword } = require('../services/password');
const { autenticar, crearSesion, cerrarSesion } = require('../middleware/autenticacion');

const router = express.Router();
const intentos = new Map();
const VENTANA = 15 * 60 * 1000;

function datosPublicos(usuario) {
    return {
        _id: usuario._id,
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol_id.nombre_rol,
        permisos: usuario.rol_id.permisos
    };
}


router.post('/registro', async (req, res, next) => {
    try {
        const { nombre, apellido, correo, telefono, password } = req.body || {};

        if (
            typeof nombre !== 'string' ||
            !nombre.trim() ||
            nombre.length > 100 ||
            typeof correo !== 'string' ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim()) ||
            correo.length > 254 ||
            typeof password !== 'string' ||
            password.length < 10 ||
            password.length > 128
        ) {
            return res.status(400).json({
                mensaje: 'Ingresa un nombre, correo y contraseña válidos'
            });
        }

        if (
            (apellido !== undefined &&
                (typeof apellido !== 'string' || apellido.length > 100)) ||
            (telefono !== undefined &&
                (typeof telefono !== 'string' || telefono.length > 25))
        ) {
            return res.status(400).json({
                mensaje: 'Apellido o teléfono inválido'
            });
        }

        const correoNormalizado = correo.trim().toLowerCase();

        const usuarioExistente = await Usuario.findOne({
            correo: correoNormalizado
        });

        if (usuarioExistente) {
            return res.status(409).json({
                mensaje: 'El correo ya está registrado'
            });
        }

        const rol = await RolPermiso.findOne({
            nombre_rol: 'Cliente',
            estado: 'activo'
        });

        if (!rol) {
            return res.status(503).json({
                mensaje: 'El registro no está disponible'
            });
        }

        const passwordHash = await crearHash(password);
        await Usuario.create({
            nombre: nombre.trim(),
            apellido: apellido?.trim(),
            correo: correoNormalizado,
            telefono: telefono?.trim(),
            password_hash: passwordHash,
            rol_id: rol._id,
            estado: 'activo'
      });
       
       return res.status(201).json({
            mensaje: 'Usuario registrado correctamente'
       });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                mensaje: 'El correo ya está registrado'
            });
        }

        next(error);
    }
});


router.post('/login', async (req, res, next) => {
    try {
        const { correo, password } = req.body || {};

        if (
            typeof correo !== 'string' ||
            typeof password !== 'string' ||
            correo.length > 254 ||
            password.length > 128
        ) {
            return res.status(400).json({
                mensaje: 'Ingresa correo y contraseña válidos'
            });
        }

        for (const [ip, valor] of intentos) {
            if (valor.vence <= Date.now()) {
                intentos.delete(ip);
            }
        }

        const control = intentos.get(req.ip) || {
            cantidad: 0,
            vence: Date.now() + VENTANA
        };

        if (control.cantidad >= 10 || intentos.size >= 10000) {
            return res.status(429).json({
                mensaje: 'Demasiados intentos. Intenta en 15 minutos'
            });
        }

        control.cantidad++;
        intentos.set(req.ip, control);

        const usuario = await Usuario.findOne({
            correo: correo.trim().toLowerCase()
        })
            .select('+password_hash')
            .populate('rol_id');

        if (
            !usuario ||
            usuario.estado !== 'activo' ||
            !usuario.rol_id ||
            usuario.rol_id.estado !== 'activo' ||
            !await verificarPassword(password, usuario.password_hash)
        ) {
            return res.status(401).json({
                mensaje: 'Correo o contraseña incorrectos'
            });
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

    res.json({
        mensaje: 'Sesión cerrada'
    });
});

module.exports = router;
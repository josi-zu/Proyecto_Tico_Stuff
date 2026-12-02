
const express = require('express');
const Usuario = require('../models/Usuario');
const { autenticar } = require('../middleware/autenticacion');
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(autenticar);
router.use(permitirRoles('Cliente'));
router.use(exigirPermiso('gestionar_perfil'));

function datosPerfil(usuario) {
    return {
        _id: usuario._id,
        nombre: usuario.nombre,
        apellido: usuario.apellido || '',
        correo: usuario.correo,
        telefono: usuario.telefono || '',
        preferencias: {
            marcas_favoritas:
                usuario.preferencias?.marcas_favoritas || [],
            categorias_favoritas:
                usuario.preferencias?.categorias_favoritas || []
        }
    };
}

function listaValida(lista) {
    return Array.isArray(lista) &&
        lista.length <= 30 &&
        lista.every(valor =>
            typeof valor === 'string' &&
            valor.trim().length > 0 &&
            valor.length <= 100
        );
}

router.get('/', (req, res) => {
    res.json(datosPerfil(req.usuario));
});

router.put('/', async (req, res, next) => {
    try {
        const { nombre, apellido, telefono, preferencias } = req.body || {};

        if (
            typeof nombre !== 'string' ||
            !nombre.trim() ||
            nombre.length > 100 ||
            typeof apellido !== 'string' ||
            apellido.length > 100 ||
            typeof telefono !== 'string' ||
            telefono.length > 25
        ) {
            return res.status(400).json({
                mensaje: 'Datos personales inválidos'
            });
        }

        if (
            !preferencias ||
            !listaValida(preferencias.marcas_favoritas) ||
            !listaValida(preferencias.categorias_favoritas)
        ) {
            return res.status(400).json({
                mensaje: 'Preferencias inválidas'
            });
        }

        const usuario = await Usuario.findOneAndUpdate(
            {
                _id: req.usuario._id,
                estado: 'activo'
            },
            {
                $set: {
                    nombre: nombre.trim(),
                    apellido: apellido.trim(),
                    telefono: telefono.trim(),
                    preferencias: {
                        marcas_favoritas: [
                            ...new Set(preferencias.marcas_favoritas.map(v => v.trim()))
                        ],
                        categorias_favoritas: [
                            ...new Set(preferencias.categorias_favoritas.map(v => v.trim()))
                        ]
                    }
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!usuario) {
            return res.status(404).json({
                mensaje: 'Usuario no encontrado'
            });
        }

        res.json({
            mensaje: 'Perfil actualizado correctamente',
            data: datosPerfil(usuario)
        });

    } catch (error) {
        next(error);
    }
});

module.exports = router;

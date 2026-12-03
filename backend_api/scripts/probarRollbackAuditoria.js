
require('dotenv').config();

const mongoose = require('mongoose');
const Categoria = require('../models/Categoria');
const { registrarAuditoria } = require('../services/auditoria');

async function main() {
    const uri = process.env.MONGO_URI;

    if (!uri) {
        throw new Error('No se encontró MONGO_URI en el archivo .env');
    }

    await mongoose.connect(uri);

    if (mongoose.connection.name !== 'TicoStuff_PruebaCompleta') {
        throw new Error('La prueba solo puede ejecutarse en TicoStuff_PruebaCompleta');
    }

    const slug = 'prueba-rollback-auditoria';
    const sesionMongo = await mongoose.startSession();

    try {
        const existente = await Categoria.exists({ slug });

        if (existente) {
            throw new Error('Ya existe una categoría con el slug de prueba');
        }

        try {
            await sesionMongo.withTransaction(async () => {
                const categoria = new Categoria({
                    nombre: 'Prueba Rollback Auditoria',
                    descripcion: 'Registro temporal para verificar rollback',
                    slug,
                    estado: 'activo'
                });

                await categoria.save({ session: sesionMongo });

                await registrarAuditoria(
                    { usuario: {}, ip: '127.0.0.1' },
                    'crear',
                    'categorias',
                    categoria._id,
                    null,
                    categoria,
                    sesionMongo
                );
            });

            throw new Error('La auditoría no falló como se esperaba');
        } catch (error) {
            if (error.message === 'La auditoría no falló como se esperaba') {
                throw error;
            }

            console.log('Error provocado durante la auditoría:', error.message);
        }

        const categoriaRestante = await Categoria.findOne({ slug }).lean();

        if (categoriaRestante) {
            throw new Error('ERROR: La categoría permaneció guardada');
        }

        console.log('PRUEBA EXITOSA: La categoría no fue guardada.');
        console.log('ROLLBACK CONFIRMADO.');
    } finally {
        await sesionMongo.endSession();
        await mongoose.disconnect();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

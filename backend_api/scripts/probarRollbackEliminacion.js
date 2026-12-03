
require('dotenv').config();

const mongoose = require('mongoose');
const Categoria = require('../models/Categoria');
const { registrarAuditoria } = require('../services/auditoria');

async function main() {
    const uri = process.env.MONGO_URI;

    if (!uri) {
        throw new Error('No se encontró MONGO_URI en .env');
    }

    await mongoose.connect(uri);

    const sesionMongo = await mongoose.startSession();

    try {
        if (mongoose.connection.name !== 'TicoStuff_PruebaCompleta') {
            throw new Error('Base de datos de prueba incorrecta');
        }

        const categoriaId = '6b10eab0e9b252eeafd11a70';

        const original = await Categoria.findById(categoriaId).lean();

        if (!original) {
            throw new Error('No se encontró la categoría de prueba');
        }

        console.log('Categoría original:', original.nombre);

        let falloAuditoria = false;

        try {
            await sesionMongo.withTransaction(async () => {
                const eliminado = await Categoria.findOneAndDelete(
                    { _id: categoriaId },
                    { session: sesionMongo }
                );

                if (!eliminado) {
                    throw new Error('No se pudo eliminar la categoría');
                }

                await registrarAuditoria(
                    { usuario: {}, ip: '127.0.0.1' },
                    'eliminar',
                    'categorias',
                    eliminado._id,
                    original,
                    null,
                    sesionMongo
                );
            });
        } catch (error) {
            if (error.message !== 'No se pudo registrar la auditoría') {
                throw error;
            }

            falloAuditoria = true;
            console.log('Error de auditoría provocado correctamente.');
        }

        if (!falloAuditoria) {
            throw new Error('La auditoría no falló como se esperaba');
        }

        const despues = await Categoria.findById(categoriaId).lean();

        if (!despues) {
            throw new Error('ERROR: La categoría fue eliminada');
        }

        if (
            despues.nombre !== original.nombre ||
            despues.slug !== original.slug ||
            despues.estado !== original.estado ||
            despues.__v !== original.__v
        ) {
            throw new Error('ERROR: Los datos originales cambiaron');
        }

        console.log('Categoría recuperada:', despues.nombre);
        console.log('PRUEBA EXITOSA: La categoría permanece registrada.');
        console.log('ROLLBACK DE ELIMINACION CONFIRMADO.');
    } finally {
        await sesionMongo.endSession();
        await mongoose.disconnect();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

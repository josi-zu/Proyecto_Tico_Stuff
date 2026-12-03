const mongoose = require('mongoose');
function error(mensaje, status = 400) { return Object.assign(new Error(mensaje), { status, expuesto: true }); }
function objeto(valor) {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw error('Datos inválidos');
    return valor;
}
function texto(valor, campo, limite, obligatorio = true) {
    if (valor === undefined && !obligatorio) return '';
    if (typeof valor !== 'string' || valor.length > limite || (obligatorio && !valor.trim())) throw error('Revisa el campo ' + campo);
    return valor.trim();
}
function id(valor) {
    if (typeof valor !== 'string' || !mongoose.isObjectIdOrHexString(valor)) throw error('Identificador inválido');
    return valor;
}
function centavos(valor) {
    const cadena = String(valor);
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(cadena)) throw error('Importe monetario inválido');
    const [entero, decimal = ''] = cadena.split('.');
    const resultado = Number(entero) * 100 + Number(decimal.padEnd(2, '0'));
    if (!Number.isSafeInteger(resultado)) throw error('Importe fuera de rango');
    return resultado;
}
function decimal(valor) {
    if (!Number.isSafeInteger(valor) || valor < 0) throw error('Importe fuera de rango');
    return `${Math.floor(valor / 100)}.${String(valor % 100).padStart(2, '0')}`;
}
function pagina(req) {
    const valor = Number(req.query.pagina || 1);
    if (!Number.isSafeInteger(valor) || valor < 1 || valor > 10000) throw error('Página inválida');
    return valor;
}
module.exports = { error, objeto, texto, id, centavos, decimal, pagina };


const nodemailer = require('nodemailer');

async function enviarRecuperacion(correo, token) {
    const host = process.env.SMTP_HOST; const port = Number(process.env.SMTP_PORT);
    if (!host || !port || !process.env.SMTP_FROM || !process.env.FRONTEND_URL) { throw new Error('Configuración de correo incompleta'); }
    const esLocal = ['127.0.0.1', 'localhost'].includes(host);
    if (esLocal && process.env.NODE_ENV === 'production') { throw new Error('Mailpit no está permitido en producción'); }
    const transporte = nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: !esLocal && port !== 465, ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {}) });
    const enlace = new URL('/restablecer.html', process.env.FRONTEND_URL);
    enlace.hash = new URLSearchParams({ token }).toString();
    await transporte.sendMail({ from: process.env.SMTP_FROM, to: correo, subject: 'Recuperación de contraseña - Tico Stuff', text: 'Solicitaste recuperar tu contraseña de Tico Stuff.\n\n' + 'Ingresa al siguiente enlace:\n' + enlace.toString() + '\n\nEl enlace vence en 15 minutos y solo puede usarse una vez.' + '\nSi no solicitaste este cambio, ignora este mensaje.' });
}

module.exports = { enviarRecuperacion };

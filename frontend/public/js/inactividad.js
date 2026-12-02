
export function iniciarInactividad(urlSesion) {
    const DURACION = 15 * 60 * 1000; const INTERVALO = 30 * 1000;
    let ultimaActividad = Date.now(); let ultimaConsulta = Date.now(); let temporizador; let cerrando = false; let consultando = false;

    function programarCierre() {
        clearTimeout(temporizador);
        const restante = DURACION - (Date.now() - ultimaActividad);
        temporizador = setTimeout(comprobarInactividad, Math.max(0, restante));
    }

    async function cerrarPorInactividad() {
        if (cerrando) return;
        cerrando = true;
        clearTimeout(temporizador);
        try {
            const respuesta = await fetch(urlSesion + '/logout', { method: 'POST', credentials: 'include' });
            if (!respuesta.ok) { throw new Error('No se pudo confirmar el cierre'); }
            location.replace('sesion.html?inactividad=1');
        } catch (error) { location.replace('sesion.html?inactividad=2'); }
    }

    function comprobarInactividad() {
        if (cerrando) return;
        if (Date.now() - ultimaActividad >= DURACION) { cerrarPorInactividad(); } else { programarCierre(); }
    }

    async function registrarActividad() {
        if (cerrando) return;
        const ahora = Date.now();
        if (ahora - ultimaActividad >= DURACION) {
            cerrarPorInactividad();
            return;
        }
        ultimaActividad = ahora;
        programarCierre();
        if (consultando || ahora - ultimaConsulta < INTERVALO) { return; }
        ultimaConsulta = ahora;
        consultando = true;
        try {
            const respuesta = await fetch(urlSesion + '/actual', { credentials: 'include', cache: 'no-store' });
            if (respuesta.status === 401 && !cerrando) {
                cerrando = true;
                clearTimeout(temporizador);
                location.replace('sesion.html?inactividad=1');
            }
        } catch (error) { console.log('No se pudo comprobar la sesión'); } finally { consultando = false; }
    }

    const eventos = ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'];
    eventos.forEach(function (evento) { document.addEventListener(evento, registrarActividad, { passive: true }); });
    document.addEventListener('visibilitychange', comprobarInactividad);
    programarCierre();
}

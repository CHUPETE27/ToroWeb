// Duelo de cartas en la página (duelo.html?id=<id>, /duelo modo:página de ToroBot). El duelo vive en bot.js (bloque DUELO DE CARTAS,
// rutas /api/duelo/*): las reglas, los turnos y lo apostado se deciden allá; aquí solo se muestra y se manda cada jugada.
// Las cartas se dibujan con el código del álbum (album.js, window.ToroCartas). Nicks y textos del servidor van siempre como texto.
(() => {
    'use strict';
    const API = 'https://torobot-izu5.onrender.com';
    const ID = localStorage.getItem('toroHaxLoggedId');
    const TOKEN = localStorage.getItem('toroHaxToken');
    const DUELO = (new URLSearchParams(location.search).get('id') || '').toLowerCase();
    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const C = window.ToroCartas;

    const $ = (sel, el = document) => el.querySelector(sel);
    const crear = (tag, clase, texto) => {
        const e = document.createElement(tag);
        if (clase) e.className = clase;
        if (texto != null) e.textContent = texto;
        return e;
    };
    const fmt = n => Math.round(Number(n || 0)).toLocaleString('es-CL');
    const pausa = ms => new Promise(r => setTimeout(r, ms));
    const animar = ms => pausa(sinMovimiento.matches ? Math.min(ms, 120) : ms); // las pausas de las animaciones
    const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const mult = m => String(Math.round(m * 100) / 100).replace('.', ',');

    const est = {
        d: null, ultima: null, clave: '', desfase: 0, animando: false, animada: 0, finMostrado: false,
        sel: null, rondaSel: 0, miJugada: '', verReyes: 36, enviando: false, reglas: null, ticUltimo: -1
    };
    const EN_JUEGO = ['jugando', 'resolviendo', 'repartiendo'];

    // ---------- Servidor ----------
    async function pedir(ruta, cuerpo) {
        const r = await fetch(API + ruta, cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.assign({ numericId: Number(ID), token: TOKEN, id: DUELO }, cuerpo)) } : undefined);
        const d = await r.json().catch(() => ({ success: false, message: 'El servidor no respondió bien. Inténtalo de nuevo.' }));
        if (d.code === 'session') {
            localStorage.clear();
            sessionStorage.setItem('toroHaxVolver', 'duelo.html' + location.search);
            window.location.href = 'login.html';
            throw new Error('sesión');
        }
        return d;
    }
    const rutaEstado = () => `/api/duelo/estado?id=${encodeURIComponent(DUELO)}&numericId=${encodeURIComponent(ID)}&token=${encodeURIComponent(TOKEN)}&espera=1&conocido=${encodeURIComponent(est.clave)}`;

    // Espera larga: el servidor responde cuando cambia lo que ves o a los 25 s
    async function seguir() {
        for (;;) {
            const t0 = Date.now();
            let r;
            try { r = await pedir(rutaEstado()); } catch (e) {
                if (e.message === 'sesión') return;
                await pausa(4000);
                continue;
            }
            if (!r.success) {
                if (['no_existe', 'no_es_parte', 'en_discord'].includes(r.code)) { if (!(est.d && est.d.final)) sinDuelo(r.message); return; }
                await pausa(5000);
                continue;
            }
            // El reloj del servidor: solo de una respuesta rápida (una que esperó 25 s trae la hora de cuando empezó)
            if (Date.now() - t0 < 1500) est.desfase = r.ahora - Date.now();
            const cambio = r.clave !== est.clave;
            await aplicar(r);
            if (est.d && est.d.final) return; // terminado: ya no cambia
            if (!cambio) await pausa(300);
        }
    }
    // Una acción (botón): responde con lo que ves después de hacerla
    async function accion(cuerpo, boton) {
        if (est.enviando) return null;
        est.enviando = true;
        if (boton) boton.disabled = true;
        try {
            const r = await pedir('/api/duelo/accion', cuerpo);
            if (!r.success) { aviso(limpiar(r.message || 'No se pudo.'), 'error'); return null; }
            await aplicar(r);
            return r;
        } catch (e) {
            if (e.message !== 'sesión') aviso('Sin conexión con el servidor. Inténtalo de nuevo.', 'error');
            return null;
        } finally {
            est.enviando = false;
            if (boton) boton.disabled = false;
            if (est.d) pintar();
        }
    }

    // ---------- Texto con el formato de Discord (**negrita**, `código`, \escapes), siempre como texto ----------
    function ponerMd(el, texto) {
        el.replaceChildren();
        const t = String(texto || '');
        let buf = '', negrita = false, codigo = false;
        const soltar = () => {
            if (!buf) return;
            el.appendChild(negrita || codigo ? crear(codigo ? 'code' : 'b', null, buf) : document.createTextNode(buf));
            buf = '';
        };
        for (let i = 0; i < t.length; i++) {
            const c = t[i];
            if (c === '\\' && i + 1 < t.length) { buf += t[++i]; continue; }
            if (c === '*' && t[i + 1] === '*') { soltar(); negrita = !negrita; i++; continue; }
            if (c === '`') { soltar(); codigo = !codigo; continue; }
            if (c === '\n') { soltar(); el.appendChild(document.createElement('br')); continue; }
            buf += c;
        }
        soltar();
        return el;
    }
    const limpiar = t => String(t || '').replace(/\*\*/g, '').replace(/\\(.)/g, '$1');

    // ---------- Sonidos (Web Audio, sin archivos, como el álbum) ----------
    const sonido = (() => {
        let ctx = null, salida = null;
        let activo = localStorage.getItem('toroHaxDueloSonido') !== '0';
        function audio() {
            if (!activo) return null;
            if (!ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                ctx = new AC();
                salida = ctx.createGain();
                salida.gain.value = 0.5;
                salida.connect(ctx.destination);
            }
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            return ctx;
        }
        function volumen(t0, ataque, dur, vol) {
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(vol, t0 + ataque);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            g.connect(salida);
            return g;
        }
        function tono(t0, hz, dur, tipo, vol, hasta) {
            const o = ctx.createOscillator();
            o.type = tipo;
            o.frequency.setValueAtTime(hz, t0);
            if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
            o.connect(volumen(t0, 0.008, dur, vol));
            o.start(t0);
            o.stop(t0 + dur + 0.05);
        }
        function ruido(t0, dur, tipo, desde, hasta, vol) {
            const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
            const x = b.getChannelData(0);
            for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
            const s = ctx.createBufferSource();
            s.buffer = b;
            const f = ctx.createBiquadFilter();
            f.type = tipo;
            f.Q.value = 0.8;
            f.frequency.setValueAtTime(desde, t0);
            if (hasta) f.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
            s.connect(f).connect(volumen(t0, 0.02, dur, vol));
            s.start(t0);
        }
        const con = fn => () => { if (audio()) fn(ctx.currentTime); };
        return {
            get activo() { return activo; },
            alternar() { activo = !activo; localStorage.setItem('toroHaxDueloSonido', activo ? '1' : '0'); if (activo) audio(); return activo; },
            despertar: audio,
            elegir: con(t => tono(t, 880, 0.07, 'triangle', 0.12)),
            carta: con(t => ruido(t, 0.22, 'bandpass', 800, 3600, 0.3)),
            listo: con(t => { tono(t, 660, 0.12, 'triangle', 0.15); tono(t + 0.09, 990, 0.16, 'triangle', 0.15); }),
            espada: con(t => ruido(t, 0.32, 'bandpass', 500, 5200, 0.4)),
            escudo: con(t => { tono(t, 1250, 0.55, 'sine', 0.12); tono(t, 1870, 0.4, 'sine', 0.07); ruido(t, 0.06, 'highpass', 3000, 0, 0.2); }),
            golpe: con(t => { tono(t, 150, 0.24, 'sine', 0.7, 45); ruido(t, 0.13, 'lowpass', 1600, 300, 0.45); }),
            cura: con(t => [523.3, 659.3, 784, 1046.5].forEach((hz, i) => tono(t + i * 0.07, hz, 0.4, 'triangle', 0.11))),
            aturdido: con(t => { tono(t, 700, 0.6, 'sine', 0.1, 320); tono(t + 0.05, 1050, 0.55, 'sine', 0.06, 480); }),
            tic: con(t => tono(t, 1500, 0.035, 'square', 0.04)),
            ko: con(t => { tono(t, 220, 0.9, 'sawtooth', 0.12, 55); ruido(t, 0.5, 'lowpass', 900, 120, 0.35); }),
            victoria: con(t => { [523.3, 659.3, 784, 1046.5].forEach((hz, i) => tono(t + i * 0.12, hz, 0.3, 'triangle', 0.14));
                [523.3, 659.3, 784, 1046.5].forEach(hz => tono(t + 0.55, hz, 1.2, 'triangle', 0.08)); }),
            derrota: con(t => [392, 349.2, 311.1, 261.6].forEach((hz, i) => tono(t + i * 0.22, hz, 0.45, 'triangle', 0.13)))
        };
    })();

    // ---------- Avisos ----------
    let avisoTimer = null;
    function aviso(msg, tipo) {
        if (!msg) return;
        const el = $('#avisoAlb');
        el.textContent = msg;
        el.className = `aviso-alb ver ${tipo || ''}`;
        clearTimeout(avisoTimer);
        avisoTimer = setTimeout(() => { el.className = 'aviso-alb'; }, 4200);
    }
    function sinDuelo(msg) {
        $('#dlCargando').hidden = true;
        ['#vApuesta', '#vReyes', '#vJuego', '#historial'].forEach(s => { $(s).hidden = true; });
        $('#vEspera').hidden = false;
        $('#esperaTitulo').textContent = '🃏 Duelo de cartas';
        $('#esperaTexto').textContent = `${limpiar(msg || 'Este duelo no está disponible.')} Para jugar uno, usa /duelo en el Discord de ToroHax y elige jugarlo en la página.`;
    }

    // ---------- Cartas ----------
    // Pone una carta en un contenedor solo si cambió (así no parpadea ni reinicia sus animaciones en cada estado)
    function ponerCarta(el, cardId, rareza) {
        const k = `${cardId}:${rareza}`;
        if (el.dataset.carta === k) return;
        el.dataset.carta = k;
        el.replaceChildren(C.carta(cardId, rareza));
    }
    function partes(cartas) {
        const p = crear('div', `partes${cartas.length === 1 ? ' una' : ''}`);
        cartas.forEach(c => p.appendChild(C.carta(c.cardId, c.rareza)));
        return p;
    }
    const dorso = () => { const d = crear('div', 'dorso'); const i = crear('img'); i.src = 'logo_torohax.png'; i.alt = ''; d.appendChild(i); return d; };

    // ---------- Estado ----------
    // Cada estado nuevo se pinta; si trae una ronda nueva, antes se anima (lo que llegue mientras, se pinta al terminar)
    async function aplicar(r) {
        est.clave = r.clave;
        est.ultima = r.duelo;
        if (est.animando) return;
        while (est.ultima && est.ultima !== est.d) {
            const d = est.ultima, antes = est.d, u = d.ultimaRonda;
            if (antes && !antes.juego && d.juego && !u) { // se acaban de revelar los Reyes
                est.d = d;
                pintar();
                est.animando = true;
                try { await animarReyes(); } finally { est.animando = false; }
            }
            else if (u && u.ronda !== est.animada) {
                est.animada = u.ronda;
                if (antes && antes.juego) { est.animando = true; try { await animarRonda(antes, d); } finally { est.animando = false; } }
                agregarHistorial(u);
            }
            if (antes && antes.piedad === antes.yo && d.piedad < 0 && d.estado === 'jugando') aviso(`😈 ${d.lados[1 - d.yo].nombre} no tuvo piedad: el duelo sigue.`, 'error');
            est.d = d;
            pintar();
        }
    }

    function pintar() {
        const d = est.d;
        if (!d) return;
        $('#dlCargando').hidden = true;
        $('#dlCab').hidden = false;
        $('#dlVs').textContent = `${d.lados[0].nombre} 🆚 ${d.lados[1].nombre}`;
        const fase = ['apuesta', 'iniciando'].includes(d.estado) ? 'apuesta' : ['reyes', 'revelando'].includes(d.estado) ? 'reyes' : d.juego ? 'juego' : 'espera';
        $('#vEspera').hidden = fase !== 'espera';
        $('#vApuesta').hidden = fase !== 'apuesta';
        $('#vReyes').hidden = fase !== 'reyes';
        $('#vJuego').hidden = fase !== 'juego';
        $('#historial').hidden = fase !== 'juego';
        $('#dlFase').textContent = { apuesta: '💰 Apuesta', reyes: '👑 Reyes', juego: d.final ? '🏁 Terminado' : `🃏 Ronda ${d.juego ? d.juego.ronda : ''}`, espera: d.final ? '🏁 Terminado' : '⏳ Esperando' }[fase];
        if (fase === 'apuesta') pintarApuesta();
        else if (fase === 'reyes') pintarReyes();
        else if (fase === 'juego') pintarJuego();
        else pintarEspera();
        tictac();
        if (d.final && !est.finMostrado && !est.animando) mostrarFinal();
    }

    function pintarEspera() {
        const d = est.d;
        $('#esperaTitulo').textContent = d.final ? '🏁 Fin del duelo' : '🃏 Duelo de cartas';
        if (d.final) return ponerMd($('#esperaTexto'), d.final.texto);
        $('#esperaTexto').textContent = d.estado === 'reto'
            ? `Esperando que ${d.lados[1].nombre} acepte el duelo en Discord.` : 'Preparando el duelo…';
    }

    // ---------- Apuesta ----------
    function pintarApuesta() {
        const d = est.d, yo = d.yo, rv = 1 - yo, ap = d.apuesta, guardando = d.estado === 'iniciando';
        [['#apuestaA', 0], ['#apuestaB', 1]].forEach(([sel, i]) => {
            const el = $(sel);
            el.replaceChildren(document.createTextNode(d.lados[i].nombre), crear('small', null, i === yo ? 'Tú' : 'Rival'));
        });
        const p = $('#propuesta');
        p.hidden = !ap;
        if (ap) p.replaceChildren(document.createTextNode(`💰 ${ap.lado === yo ? 'Propusiste' : `${d.lados[ap.lado].nombre} propone`} `),
            crear('b', null, `${fmt(ap.monto)} ToroCoins`), document.createTextNode(` cada uno (pozo de ${fmt(ap.monto * 2)}).${ap.lado === yo ? ` Esperando que ${d.lados[rv].nombre} acepte.` : ''}`));
        const inp = $('#montoApuesta');
        inp.min = d.minimo;
        inp.placeholder = `Mínimo ${fmt(d.minimo)}`;
        const ok = $('#btnAceptarApuesta');
        ok.hidden = !ap || ap.lado === yo;
        if (ap) ok.textContent = `✅ Aceptar ${fmt(ap.monto)} ToroCoins`;
        document.querySelectorAll('#vApuesta button, #montoApuesta').forEach(b => { b.disabled = guardando || est.enviando; });
        if (guardando) { p.hidden = false; p.textContent = '⏳ Guardando la apuesta…'; }
    }

    // ---------- Reyes ----------
    function pintarReyes() {
        const d = est.d, yo = d.yo, rv = 1 - yo;
        $('#reyesTexto').textContent = `💰 Apuesta guardada: ${fmt(d.monto)} ToroCoins cada uno (pozo de ${fmt(d.monto * 2)}). Elige en secreto una carta de jugador repetida: su vida sale de las atajadas y recuperaciones del jugador, y su rareza multiplica el ataque y la defensa de tus otras cartas. Si pierdes, el ganador se lleva esta copia.`;
        $('#reyRivalEstado').textContent = d.estado === 'revelando' ? '⏳ Revelando los Reyes…' : `${d.lados[rv].eligio ? '✅' : '⏳'} ${d.lados[rv].nombre} ${d.lados[rv].eligio ? 'ya eligió su Rey' : 'está eligiendo'}`;
        const grid = $('#gridReyes');
        if (!d.reyes) { grid.replaceChildren(crear('div', 'vacio', 'Cargando tus cartas…')); $('#btnMasReyes').hidden = true; return; }
        const q = norm($('#buscarRey').value).replace(/^#/, '');
        const lista = d.reyes.filter(r => !q || norm(r.nombre).includes(q) || r.cardId === q);
        if (!lista.length) { grid.replaceChildren(crear('div', 'vacio', d.reyes.length ? 'Ninguna carta coincide.' : '⚠️ Ya no tienes cartas de jugador repetidas: cancela el duelo.')); $('#btnMasReyes').hidden = true; return; }
        const clave = `${q}|${est.verReyes}|${d.miRey}|${d.estado}|${lista.length}`;
        if (grid.dataset.clave !== clave) {
            grid.dataset.clave = clave;
            grid.replaceChildren(...lista.slice(0, est.verReyes).map(r => {
                const b = crear('button', `op-rey${r.key === d.miRey ? ' elegido' : ''}`);
                b.type = 'button';
                b.disabled = d.estado !== 'reyes';
                b.setAttribute('aria-pressed', String(r.key === d.miRey));
                b.appendChild(C.carta(r.cardId, r.rareza));
                b.appendChild(crear('span', 'stats', `❤️ ${fmt(r.stats.vida)} · ⚔️ ${fmt(r.stats.atk)} · 🛡️ ${fmt(r.stats.def)}${r.n > 1 ? ` · ×${r.n}` : ''}`));
                b.addEventListener('click', () => { if (r.key !== est.d.miRey) { sonido.elegir(); accion({ accion: 'rey', key: r.key }, b); } });
                return b;
            }));
        }
        $('#btnMasReyes').hidden = lista.length <= est.verReyes;
    }

    // ---------- Juego ----------
    const vidaClase = (v, max) => (v / max < 0.3 ? 'baja' : v / max < 0.6 ? 'media' : '');
    function pintarVida(el, v, max) {
        $('.txt', el).replaceChildren(crear('i', 'fa-solid fa-heart'), document.createTextNode(` ${fmt(v)} `), crear('small', null, `/ ${fmt(max)}`));
        const barra = $('.barra-vida', el);
        barra.className = `barra-vida ${vidaClase(v, max)}`;
        $('span', barra).style.width = `${Math.max(0, Math.min(100, 100 * v / max))}%`;
    }
    function pasivaTexto(L) {
        const p = L.pasiva, perm = L.perm;
        return [`×${mult(p.mult)}`, p.atk && `+${fmt(p.atk)} ATK`, p.def && `+${fmt(p.def)} DEF`, perm.torero && `Torero ×${mult(1.5 ** perm.torero)}`,
            perm.atk && `+${fmt(perm.atk)} ATK siempre`, perm.def && `+${fmt(perm.def)} DEF siempre`].filter(Boolean).join(' · ');
    }
    function pintarFicha(el, d, i) {
        const L = d.juego.lados[i], l = d.lados[i], esYo = i === d.yo, jugando = d.estado === 'jugando';
        const estado = d.final ? '' : L.aturdido ? '💫 Aturdido: no juega esta ronda' : !jugando ? '⏳ Resolviendo…' : l.listo ? '✅ Listo' : '⏳ Armando su jugada';
        el.replaceChildren(crear('b', null, `${esYo ? '🫵 ' : ''}${l.nombre}`),
            crear('span', 'st', `👑 ${L.rey.nombre}${L.rey.exclusiva ? ' · EXCLUSIVA' : ''}`),
            crear('span', 'st extra', `✨ ${pasivaTexto(L)}`), crear('span', 'st extra', `🃏 ${L.cartas} de jugador · ⚔️ Rey ${fmt(L.rey.atk)}`));
        if (estado) el.appendChild(crear('span', l.listo && !L.aturdido ? 'listo' : 'st', estado));
    }
    function pintarRey(caja, L) {
        ponerCarta(caja, L.rey.cardId, L.rey.rareza);
        if (!$('.corona', caja)) caja.appendChild(crear('i', 'fa-solid fa-crown corona'));
        const estrellas = $('.estrellas', caja);
        if (L.aturdido && !estrellas) caja.appendChild(crear('span', 'estrellas', '💫'));
        if (!L.aturdido && estrellas) estrellas.remove();
        caja.classList.toggle('ko', L.rey.vida <= 0);
    }
    function pintarJuego() {
        const d = est.d, g = d.juego, yo = d.yo, rv = 1 - yo;
        pintarRey($('#reyRival'), g.lados[rv]);
        pintarRey($('#reyYo'), g.lados[yo]);
        if (!est.animando) { pintarVida($('#vidaRival'), g.lados[rv].rey.vida, g.lados[rv].rey.vidaMax); pintarVida($('#vidaYo'), g.lados[yo].rey.vida, g.lados[yo].rey.vidaMax); }
        pintarFicha($('#fichaRival'), d, rv);
        pintarFicha($('#fichaYo'), d, yo);
        $('#dorsoRival').hidden = !(d.estado === 'jugando' && d.lados[rv].listo && !g.lados[rv].aturdido);
        const piedad = $('#avisoPiedad');
        piedad.hidden = !(d.estado === 'jugando' && d.piedad === rv);
        if (!piedad.hidden) $('#avisoPiedadTxt').textContent = `🏳️ ${d.lados[rv].nombre} pide piedad: si aceptas, cada uno recupera su apuesta y su Rey.`;
        pintarMano();
    }

    // La jugada que se arma (se reinicia en cada ronda); por defecto, la carta de jugador más fuerte
    function jugadaActual() {
        const d = est.d, g = d.juego, op = g.opciones;
        if (est.rondaSel !== g.ronda || !est.sel) {
            est.rondaSel = g.ronda;
            est.miJugada = '';
            est.miCarta = null;
            est.sel = { carta: op ? (op.rey ? 'rey' : op.cartas[0] && op.cartas[0].valor) : null, accion: null, especial: null, objetivo: null };
            cerrarLista();
        }
        if (op) { // lo elegido tiene que seguir disponible
            if (op.rey) est.sel.carta = 'rey';
            else if (!op.cartas.some(c => c.valor === est.sel.carta)) est.sel.carta = op.cartas[0] ? op.cartas[0].valor : null;
            if (est.sel.especial && !op.especiales.some(e => e.valor === est.sel.especial)) Object.assign(est.sel, { especial: null, objetivo: null });
        }
        return est.sel;
    }
    const especialDe = (op, valor) => op && op.especiales.find(e => e.valor === valor);
    function textoJugada(op, s) {
        const carta = op.rey ? 'tu Rey' : (op.cartas.find(c => c.valor === s.carta) || {}).nombre;
        const e = especialDe(op, s.especial);
        const quees = { atk: 'Atacas', def: 'Defiendes', pasar: 'Pasas' }[s.accion];
        return [quees ? `${quees}${s.accion === 'pasar' ? '' : ` con **${carta || '…'}**`}` : 'Elige si atacas o defiendes', e ? `✨ **${e.nombre}**: ${e.detalle}` : ''].filter(Boolean).join('. ') + '.';
    }
    function pintarMano() {
        const d = est.d, g = d.juego, yo = d.yo, op = g.opciones, s = jugadaActual();
        const activo = !!op && d.estado === 'jugando' && !d.final;
        const esp = especialDe(op, s.especial), victoria = !!esp && esp.efecto === 'victoria';
        // Carta elegida
        const caja = $('#cartaElegida'), stats = $('#statsElegida');
        const c = op && !op.rey && op.cartas.find(x => x.valor === s.carta);
        const jugada = !op && d.lados[yo].listo && !d.final && est.miCarta; // ya marcó Listo: la carta que juega
        if (jugada) { caja.className = 'elegida'; ponerCarta(caja, jugada.cardId, jugada.rareza); stats.replaceChildren(crear('span', null, jugada.texto)); }
        else if (op && op.rey) { caja.className = 'elegida'; ponerCarta(caja, g.lados[yo].rey.cardId, g.lados[yo].rey.rareza); stats.replaceChildren(crear('span', null, `⚔️ ${fmt(g.lados[yo].rey.atk)}`), crear('span', null, '👑 Tu Rey')); }
        else if (c) { caja.className = 'elegida'; ponerCarta(caja, c.cardId, c.rareza); stats.replaceChildren(crear('span', null, `⚔️ ${fmt(c.atk)}`), crear('span', null, `🛡️ ${fmt(c.def)}`)); }
        else { caja.className = 'elegida vacia'; caja.dataset.carta = ''; caja.textContent = d.final ? '🏁' : activo ? 'Elige una carta' : '🃏'; stats.replaceChildren(); }
        const btn = $('#btnCartas');
        btn.disabled = !activo || !!op.rey;
        btn.firstChild.textContent = op && op.rey ? 'Sin cartas de jugador ' : `Cartas${op ? ` (${op.cartas.reduce((n, x) => n + x.n, 0)})` : ''} `;
        if (!activo) cerrarLista();
        // Acción
        document.querySelectorAll('.acciones-jugada [data-accion]').forEach(b => {
            const a = b.dataset.accion;
            b.classList.toggle('activa', s.accion === a);
            b.disabled = !activo || (a === 'atk' && victoria) || (a === 'def' && op && op.rey);
            if (a === 'pasar') b.hidden = !victoria;
        });
        $('#btnListo').disabled = !activo || !s.accion || est.enviando;
        pintarEspecial(op, s, activo);
        // Lo que pasa
        const info = $('#infoJugada');
        if (d.final) info.textContent = '';
        else if (g.lados[yo].aturdido) info.textContent = '💫 Estás aturdido: esta ronda no juegas.';
        else if (d.lados[yo].listo) ponerMd(info, `✅ **Listo.** ${est.miJugada || ''} Esperando a tu rival.`);
        else if (d.estado !== 'jugando') info.textContent = '⏳ Resolviendo la ronda…';
        else ponerMd(info, op ? textoJugada(op, s) : '');
        const piedad = $('#btnPiedad');
        piedad.disabled = d.estado !== 'jugando' || d.piedad >= 0 || !!d.final;
        piedad.textContent = d.piedad === yo ? '🏳️ Pediste piedad…' : '🏳️ Pedir piedad';
    }
    function pintarEspecial(op, s, activo) {
        const slot = $('#slotEspecial'), e = especialDe(op, s.especial);
        slot.disabled = !activo || !op.especiales.length;
        const k = e ? `${e.valor}|${s.objetivo}` : `vacio|${slot.disabled}`;
        if (slot.dataset.k === k) return;
        slot.dataset.k = k;
        if (!e) {
            const v = crear('div', 'vacio');
            v.append(crear('i', 'fa-solid fa-wand-sparkles'), document.createTextNode(activo && !op.especiales.length ? 'Sin especiales' : 'Especial'));
            slot.replaceChildren(v);
            slot.title = 'Elegir carta especial';
            return;
        }
        const lleno = crear('div', 'lleno');
        lleno.appendChild(partes(e.cartas));
        slot.replaceChildren(lleno, crear('span', 'nombre-esp', e.nombre));
        slot.title = `${e.nombre}: ${e.detalle}`;
    }

    // Lista de cartas ("Cartas ▾")
    function abrirLista() {
        const op = est.d.juego.opciones, lista = $('#listaCartas');
        if (!op || op.rey) return;
        lista.replaceChildren(...op.cartas.map(c => {
            const b = crear('button', c.valor === est.sel.carta ? 'activa' : '');
            b.type = 'button';
            b.setAttribute('role', 'option');
            b.setAttribute('aria-selected', String(c.valor === est.sel.carta));
            const punto = crear('span', 'punto');
            punto.style.background = C.colorRz(c.rareza);
            b.append(punto, crear('span', 'nom', `${c.nombre}${c.n > 1 ? ` ×${c.n}` : ''}${c.clase === 'ideal' ? ' · 7 Ideal' : ''}`), crear('span', 'num', `⚔️ ${fmt(c.atk)} · 🛡️ ${fmt(c.def)}`));
            b.addEventListener('click', () => { est.sel.carta = c.valor; sonido.elegir(); cerrarLista(); pintarMano(); });
            return b;
        }));
        lista.hidden = false;
        $('#btnCartas').setAttribute('aria-expanded', 'true');
    }
    function cerrarLista() {
        $('#listaCartas').hidden = true;
        $('#btnCartas').setAttribute('aria-expanded', 'false');
    }

    // Ventana de especiales: elegir una (o ninguna) y, para los logos que eligen, qué carta recuperan
    function abrirEspeciales(paso) {
        const op = est.d.juego.opciones;
        if (!op) return;
        const grid = $('#gridEspeciales'), capa = $('#capaEspecial');
        const e = paso === 'objetivo' && especialDe(op, est.sel.especial);
        $('#capaEspecialTit').textContent = e ? `♻️ ${e.nombre}: ¿qué carta recupera?` : '✨ Carta especial';
        $('#capaEspecialTxt').textContent = e ? 'Elige una carta gastada en una ronda anterior.' : 'Una por ronda, además de tu carta de jugador. Se gasta al usarla.';
        const opcion = (cartas, titulo, detalle, activa, alElegir) => {
            const b = crear('button', `op-esp${activa ? ' activa' : ''}`);
            b.type = 'button';
            if (cartas) b.appendChild(partes(cartas)); else b.appendChild(crear('div', 'ninguna', '✖'));
            b.append(crear('b', null, titulo));
            if (detalle) b.append(crear('small', null, detalle));
            b.addEventListener('click', alElegir);
            return b;
        };
        if (e) grid.replaceChildren(...e.objetivos.map(o => opcion([{ cardId: o.cardId, rareza: o.rareza }], `${o.nombre}${o.n > 1 ? ` ×${o.n}` : ''}`, '', o.valor === est.sel.objetivo,
            () => { est.sel.objetivo = o.valor; sonido.elegir(); cerrarCapa(capa); pintarMano(); })));
        else grid.replaceChildren(opcion(null, 'Ninguna', 'Juegas solo tu carta.', !est.sel.especial, () => { Object.assign(est.sel, { especial: null, objetivo: null }); cerrarCapa(capa); pintarMano(); }),
            ...op.especiales.map(x => opcion(x.cartas, `${x.nombre}${x.n > 1 ? ` ×${x.n}` : ''}`, x.detalle, x.valor === est.sel.especial, () => {
                Object.assign(est.sel, { especial: x.valor, objetivo: null });
                if (x.efecto === 'victoria' && est.sel.accion === 'atk') est.sel.accion = null;
                if (x.efecto !== 'victoria' && est.sel.accion === 'pasar') est.sel.accion = null;
                sonido.carta();
                if (x.elige) return abrirEspeciales('objetivo');
                cerrarCapa(capa);
                pintarMano();
            })));
        capa.hidden = false;
    }
    function cerrarCapa(capa) {
        capa.hidden = true;
        if (capa.id === 'capaEspecial' && est.sel && est.sel.especial) {
            const e = especialDe(est.d.juego && est.d.juego.opciones, est.sel.especial);
            if (e && e.elige && !est.sel.objetivo) aviso('Elige qué carta recupera el logo (toca la carta especial otra vez).', 'error');
        }
    }

    async function marcarListo() {
        const d = est.d, s = est.sel, op = d.juego.opciones;
        if (!op || !s.accion) return aviso('Elige si atacas o defiendes.', 'error');
        const e = especialDe(op, s.especial);
        if (e && e.elige && !s.objetivo) return abrirEspeciales('objetivo');
        const texto = textoJugada(op, s), c = op.rey ? null : op.cartas.find(x => x.valor === s.carta), rey = est.d.juego.lados[est.d.yo].rey;
        const miCarta = op.rey ? { cardId: rey.cardId, rareza: rey.rareza, texto: `⚔️ ${fmt(rey.atk)}` }
            : c && { cardId: c.cardId, rareza: c.rareza, texto: s.accion === 'def' ? `🛡️ ${fmt(c.def)}` : s.accion === 'atk' ? `⚔️ ${fmt(c.atk)}` : '⏭️' };
        const r = await accion({ accion: 'jugada', ronda: d.juego.ronda, jugada: { accion: s.accion, carta: s.carta, especial: s.especial, objetivo: s.objetivo } }, $('#btnListo'));
        if (r) { est.miJugada = texto; est.miCarta = miCarta; sonido.listo(); pintar(); }
    }

    // ---------- Animaciones ----------
    async function animarReyes() {
        if (sinMovimiento.matches) return;
        sonido.carta();
        ['#reyRival', '#reyYo'].forEach(s => { const c = $(s); c.classList.remove('revela'); void c.offsetWidth; c.classList.add('revela'); });
        banner('¡A JUGAR!');
        await animar(1300);
    }
    function banner(texto) {
        const b = crear('div', 'banner-ronda', texto);
        $('#tablero').appendChild(b);
        setTimeout(() => b.remove(), 1700);
    }
    function flota(caja, texto, tipo) {
        const f = crear('div', `flota ${tipo}`, texto);
        caja.appendChild(f);
        setTimeout(() => f.remove(), 1600);
    }
    function reiniciarClase(el, clase) { el.classList.remove(clase); void el.offsetWidth; el.classList.add(clase); }

    // La ronda que se acaba de resolver: las dos jugadas al centro, las acciones, los golpes y la vida
    async function animarRonda(antes, d) {
        const u = d.ultimaRonda, yo = d.yo, rv = 1 - yo, centro = $('#centro');
        const rey = i => (i === yo ? $('#reyYo') : $('#reyRival'));
        const jugada = (i, entrada) => {
            const x = u.resumen[i], L = d.juego.lados[i], col = crear('div', `jugada ${i === yo ? 'yo' : 'rival'} ${entrada}`);
            const p = crear('div', 'principal');
            if (x.carta === 'rey') p.appendChild(C.carta(L.rey.cardId, L.rey.rareza));
            else if (x.carta) p.appendChild(i === yo ? C.carta(x.carta.cardId, x.carta.rareza) : dorso());
            else { p.classList.add('no-jugo'); p.textContent = x.aturdido ? '💫' : '😴'; }
            col.appendChild(p);
            if (x.especial) { const e = crear('div', 'esp'); e.appendChild(partes(x.especial.cartas)); e.title = x.especial.nombre; col.appendChild(e); }
            return { col, p, x };
        };
        $('#dorsoRival').hidden = true;
        const [r, m] = [jugada(rv, 'baja'), jugada(yo, 'sube')];
        centro.replaceChildren(r.col, crear('div', 'vs-centro', 'VS'), m.col);
        banner(`RONDA ${u.ronda}`);
        sonido.carta();
        await animar(900);
        // La carta del rival se da vuelta
        if (r.x.carta && r.x.carta !== 'rey') { r.p.replaceChildren(C.carta(r.x.carta.cardId, r.x.carta.rareza)); reiniciarClase(r.p, 'voltea'); sonido.carta(); await animar(500); }
        // Lo que hace cada uno
        for (const j of [r, m]) {
            const a = j.x.accion, v = j.x.valor || [];
            const txt = a === 'atk' ? `⚔️ ATACA ${v.map(fmt).join(' + ')}` : a === 'def' ? `🛡️ DEFIENDE ${fmt(v[0])}` : a === 'pasar' ? '⏭️ PASA' : j.x.aturdido ? '💫 ATURDIDO' : '😴 NO JUGÓ';
            j.p.appendChild(crear('span', `etiqueta ${a || ''}`, txt));
            if (a === 'def') j.p.parentNode.classList.add('defiende');
            if (a === 'atk') j.p.parentNode.classList.add('ataca');
        }
        if ([r, m].some(j => j.x.accion === 'def')) sonido.escudo();
        await animar(700);
        if ([r, m].some(j => j.x.accion === 'atk')) {
            sonido.espada();
            if (r.x.accion === 'atk') reiniciarClase(r.p, 'embiste-abajo');
            if (m.x.accion === 'atk') reiniciarClase(m.p, 'embiste-arriba');
            await animar(380);
        }
        // Golpes y curas: lo que cambió la vida de cada Rey
        let golpe = false, cura = false;
        for (const i of [rv, yo]) {
            const x = u.resumen[i], neto = x.vida - antes.juego.lados[i].rey.vida, caja = rey(i);
            if (x.recibe > 0) { reiniciarClase(caja, 'golpe'); golpe = true; }
            if (neto < 0) flota(caja, `−${fmt(-neto)}`, 'mal');
            else if (neto > 0) { flota(caja, `+${fmt(neto)}`, 'bien'); reiniciarClase(caja, 'curado'); cura = true; }
            else if (x.recibe > 0) flota(caja, '🛡️ 0', 'bien');
            pintarVida(i === yo ? $('#vidaYo') : $('#vidaRival'), x.vida, x.vidaMax);
        }
        if (golpe) sonido.golpe();
        if (cura) setTimeout(() => sonido.cura(), golpe ? 250 : 0);
        if (!golpe && !cura) flota(centro, 'SIN DAÑO', 'bien');
        await animar(1100);
        if (d.juego.lados.some(L => L.aturdido)) { sonido.aturdido(); await animar(400); }
        if (d.juego.lados.some(L => L.rey.vida <= 0)) { sonido.ko(); [rv, yo].forEach(i => rey(i).classList.toggle('ko', d.juego.lados[i].rey.vida <= 0)); await animar(1200); }
        centro.replaceChildren();
    }

    function agregarHistorial(u) {
        const lista = $('#historialLista');
        $('.vacio', lista) && $('.vacio', lista).remove();
        const div = crear('div', 'ronda');
        div.appendChild(crear('b', 'tit', `📜 Ronda ${u.ronda}`));
        u.log.forEach(l => div.appendChild(ponerMd(crear('p'), l)));
        lista.prepend(div);
    }

    // ---------- Final ----------
    function mostrarFinal() {
        const d = est.d, f = d.final, yo = d.yo;
        est.finMostrado = true;
        const titulo = $('#finalTitulo');
        const gane = f.ganador === yo, perdi = f.ganador === 1 - yo;
        titulo.textContent = gane ? '🏆 ¡GANASTE!' : perdi ? '💀 PERDISTE' : { empate: '🤝 EMPATE', piedad: '🏳️ PIEDAD', devuelta: '↩️ ANULADO', rechazada: '🚫 RECHAZADO', cancelada: '🚫 CANCELADO', vencida: '⌛ VENCIDO' }[d.estado] || '🏁 FIN DEL DUELO';
        titulo.className = `titulo${gane ? ' gana' : perdi ? ' pierde' : ''}`;
        ponerMd($('#finalTexto'), f.texto);
        $('#capaFinal').hidden = false;
        if (gane) { sonido.victoria(); confeti(); } else if (perdi) sonido.derrota();
        $('#dlReloj').hidden = true;
    }
    function confeti() {
        if (sinMovimiento.matches) return;
        const colores = ['#f1c40f', '#5dc8e8', '#2df2c1', '#ff4d5e', '#ffffff'];
        for (let i = 0; i < 70; i++) {
            const c = crear('div', 'confeti');
            c.style.left = `${Math.random() * 100}vw`;
            c.style.background = colores[i % colores.length];
            c.style.animationDuration = `${2.2 + Math.random() * 2}s`;
            c.style.animationDelay = `${Math.random() * 0.6}s`;
            document.body.appendChild(c);
            setTimeout(() => c.remove(), 5000);
        }
    }

    // ---------- Reloj de la etapa ----------
    function tictac() {
        const d = est.d;
        if (!d) return;
        const hasta = d.final ? 0 : d.estado === 'jugando' ? d.rondaHasta : ['apuesta', 'reyes'].includes(d.estado) ? d.expiraEn : 0;
        const reloj = $('#dlReloj');
        reloj.hidden = !hasta;
        if (!hasta) return;
        const ms = Math.max(0, hasta - (Date.now() + est.desfase)), seg = Math.ceil(ms / 1000);
        $('span', reloj).textContent = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
        reloj.classList.toggle('urgente', seg <= 15);
        // Últimos 10 s de una ronda sin marcar Listo: un tic por segundo
        if (d.estado === 'jugando' && !d.lados[d.yo].listo && seg <= 10 && seg > 0 && seg !== est.ticUltimo) { est.ticUltimo = seg; sonido.tic(); }
    }

    // ---------- Reglas (las mismas de /reglasduelo) ----------
    async function abrirReglas() {
        $('#capaReglas').hidden = false;
        if (est.reglas) return;
        try {
            const r = await fetch(`${API}/api/duelo/reglas`).then(x => x.json());
            if (!r.success) throw new Error();
            est.reglas = r.embeds;
            const cuerpo = $('#reglasCuerpo');
            cuerpo.replaceChildren();
            for (const e of r.embeds) {
                cuerpo.appendChild(crear('h3', null, e.title));
                if (e.description) e.description.split('\n').forEach(l => cuerpo.appendChild(ponerMd(crear('p'), l)));
                (e.fields || []).forEach(f => { cuerpo.appendChild(crear('h4', null, f.name)); f.value.split('\n').forEach(l => cuerpo.appendChild(ponerMd(crear('p'), l))); });
                if (e.footer) cuerpo.appendChild(crear('p', 'pie', e.footer.text));
            }
        } catch (e) { $('#reglasCuerpo').textContent = 'No se pudieron cargar las reglas. Inténtalo de nuevo.'; }
    }

    // ---------- Botones ----------
    function conectar() {
        $('#btnSonido').addEventListener('click', () => {
            const on = sonido.alternar();
            $('#btnSonido').setAttribute('aria-pressed', String(on));
            $('#btnSonido i').className = `fa-solid ${on ? 'fa-volume-high' : 'fa-volume-xmark'}`;
        });
        if (!sonido.activo) { $('#btnSonido').setAttribute('aria-pressed', 'false'); $('#btnSonido i').className = 'fa-solid fa-volume-xmark'; }
        document.addEventListener('pointerdown', () => sonido.despertar(), { passive: true });
        $('#btnReglas').addEventListener('click', abrirReglas);
        document.querySelectorAll('.capa').forEach(capa => capa.addEventListener('click', e => { if (e.target === capa || e.target.closest('[data-cerrar]')) cerrarCapa(capa); }));
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            const abierta = [...document.querySelectorAll('.capa')].find(c => !c.hidden);
            if (abierta) cerrarCapa(abierta); else cerrarLista();
        });
        // Apuesta
        $('#formApuesta').addEventListener('submit', e => {
            e.preventDefault();
            const monto = Math.floor(Number($('#montoApuesta').value));
            if (!(monto >= est.d.minimo)) return aviso(`La apuesta es de al menos ${fmt(est.d.minimo)} ToroCoins.`, 'error');
            accion({ accion: 'apuesta', monto: String(monto) }, e.submitter);
        });
        $('#btnAceptarApuesta').addEventListener('click', e => accion({ accion: 'aceptar', version: est.d.version }, e.currentTarget));
        document.querySelectorAll('[data-cancelar]').forEach(b => b.addEventListener('click', async () => {
            if (await ThUI.confirm('¿Cancelar el duelo? Si ya apostaron, cada uno recupera lo suyo.', { okText: 'Cancelar duelo', cancelText: 'Seguir', danger: true })) accion({ accion: 'cancelar' }, b);
        }));
        // Reyes
        $('#buscarRey').addEventListener('input', () => { est.verReyes = 36; if (est.d) pintarReyes(); });
        $('#btnMasReyes').addEventListener('click', () => { est.verReyes += 36; pintarReyes(); });
        // Jugada
        $('#btnCartas').addEventListener('click', e => { e.stopPropagation(); if ($('#listaCartas').hidden) abrirLista(); else cerrarLista(); });
        document.addEventListener('click', e => { if (!e.target.closest('#listaCartas')) cerrarLista(); });
        document.querySelectorAll('.acciones-jugada [data-accion]').forEach(b => b.addEventListener('click', () => {
            est.sel.accion = b.dataset.accion;
            (b.dataset.accion === 'atk' ? sonido.espada : sonido.elegir)();
            pintarMano();
        }));
        $('#slotEspecial').addEventListener('click', () => {
            const e = especialDe(est.d.juego.opciones, est.sel.especial);
            abrirEspeciales(e && e.elige && !est.sel.objetivo ? 'objetivo' : null);
        });
        $('#btnListo').addEventListener('click', marcarListo);
        // Piedad (como en Discord: uno la pide y el otro la acepta o la rechaza)
        $('#btnPiedad').addEventListener('click', async e => {
            const b = e.currentTarget;
            if (await ThUI.confirm('¿Pedir piedad? Si tu rival la acepta, el duelo termina y cada uno recupera su apuesta y su Rey.', { okText: 'Pedir piedad', cancelText: 'Seguir jugando' })) accion({ accion: 'piedad' }, b);
        });
        $('#btnPiedadSi').addEventListener('click', e => accion({ accion: 'piedad_si' }, e.currentTarget));
        $('#btnPiedadNo').addEventListener('click', e => accion({ accion: 'piedad_no' }, e.currentTarget));
        setInterval(tictac, 250);
    }

    async function iniciar() {
        const cargando = $('#dlCargando');
        if (!/^[0-9a-f]{16}$/.test(DUELO)) return sinDuelo('Falta el duelo en el enlace.');
        try {
            if (!C) throw new Error('No se pudieron cargar las cartas.');
            await C.preparar();
            conectar();
            seguir();
        } catch (e) {
            console.error(e);
            cargando.replaceChildren(crear('div', null, `❌ ${e.message && e.message.length < 140 ? e.message : 'No se pudo cargar el duelo.'}`));
            const reintentar = crear('button', 'btn-alb', 'Reintentar');
            reintentar.addEventListener('click', () => location.reload());
            cargando.appendChild(reintentar);
        }
    }
    iniciar();
})();

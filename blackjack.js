// BlackJack en la página (blackjack.html y blackjack.html?sala=<id>).
// Reglas, mazo de 52 cartas por ronda (sin repetidas), apuestas en ToroCoins y pagos viven en bot.js (bloque BLACKJACK, rutas /api/blackjack/*).
// Las cartas SVG se basan en la geometría de album/carta-base.svg: blancas con borde rojo/negro, palos tradicionales en esquinas,
// pips clásicos en 2..10, y en el centro de J/Q/K el logo de ToroHax (J) y los avatares de Discord servidos por el backend (Q y K).
(() => {
    'use strict';
    const API = 'https://torobot-izu5.onrender.com';
    const ID = Number(localStorage.getItem('toroHaxLoggedId'));
    const TOKEN = localStorage.getItem('toroHaxToken');
    if (!ID || !TOKEN) return;

    let SALA = (new URLSearchParams(location.search).get('sala') || '').toLowerCase();
    if (!/^[0-9a-f]{16}$/.test(SALA)) SALA = '';

    const NS = 'http://www.w3.org/2000/svg';
    const $ = s => document.querySelector(s);
    const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
    const svgEl = (tag, attrs = {}, texto) => {
        const e = document.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
        if (texto != null) e.textContent = texto;
        return e;
    };
    const icono = clase => { const i = crear('i', clase); i.setAttribute('aria-hidden', 'true'); return i; };
    const fmt = n => Number(n || 0).toLocaleString('es-CL');
    const pausa = ms => new Promise(r => setTimeout(r, ms));
    const COLORES = ['#5dc8e8', '#2df2c1', '#f1c40f', '#e67e22', '#9b59b6', '#e74c3c', '#1abc9c', '#3498db'];

    const est = {
        s: null, desfase: 0, enviando: false, siguiendo: false,
        sonido: localStorage.getItem('toroHaxBJSonido') !== '0',
        audioCtx: null, ultimoSonidoEstado: '', ultimaRonda: 0,
        uidCarta: 0
    };

    // ---------- Sonidos ligeros con Web Audio (sin archivos) ----------
    function tono(freq, dur, tipo = 'triangle', vol = 0.06, delay = 0) {
        if (!est.sonido) return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!est.audioCtx) est.audioCtx = new Ctx();
            const ctx = est.audioCtx;
            if (ctx.state === 'suspended') ctx.resume();
            const t = ctx.currentTime + delay;
            const osc = ctx.createOscillator(), g = ctx.createGain();
            osc.type = tipo;
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.connect(g); g.connect(ctx.destination);
            osc.start(t); osc.stop(t + dur + 0.02);
        } catch (e) { /* sin audio */ }
    }
    const sonarCarta = () => tono(520, 0.07, 'triangle', 0.05);
    const sonarGano = () => { tono(523, 0.11, 'sine', 0.07, 0); tono(659, 0.11, 'sine', 0.07, 0.09); tono(784, 0.18, 'sine', 0.08, 0.18); };
    const sonarBJ = () => { tono(587, 0.1, 'triangle', 0.08, 0); tono(784, 0.1, 'triangle', 0.08, 0.08); tono(987, 0.12, 'triangle', 0.08, 0.16); tono(1174, 0.24, 'triangle', 0.09, 0.24); };
    const sonarPerdio = () => { tono(300, 0.14, 'sawtooth', 0.04, 0); tono(220, 0.22, 'sawtooth', 0.04, 0.12); };

    // ---------- Cartas SVG basadas en album/carta-base.svg ----------
    // Marco interior doble exacto de carta-base.svg (b-path40, con su translate original)
    const MARCO_BASE_D = 'm -456.22972,16.64274 v 0.848527 h 69.10275 c 0.65658,9e-5 1.18899,0.531978 1.18908,1.188558 v 94.798865 h 0.84852 V 18.540815 c -6e-5,-1.0483 -0.85029,-1.898005 -1.89859,-1.898075 z m 0,1.65933 v 0.850077 h 68.31934 c 0.17215,-9e-5 0.3117,0.139966 0.31161,0.312126 v 94.014417 h 0.85007 V 19.086518 c 10e-5,-0.43329 -0.35115,-0.784558 -0.78444,-0.784448 z m -19.27944,27.425713 v 94.937877 c 6e-5,1.0483 0.84978,1.898 1.89807,1.89807 h 69.24228 v -0.84852 h -69.10275 c -0.65658,-9e-5 -1.18898,-0.5325 -1.18908,-1.18908 V 45.727783 Z m 1.65933,0 v 94.392167 c -1.1e-4,0.43329 0.35116,0.78456 0.78445,0.78445 h 68.69657 v -0.85059 h -68.31934 c -0.17214,9e-5 -0.31169,-0.13945 -0.3116,-0.31161 V 45.727783 Z';
    const MARCO_TRANSFORM = 'translate(490.68332,-0.27420545)';

    // Símbolos vectoriales tradicionales centrados en (0, 0), radio aproximado ~10 unidades (caja -10..10)
    const PALO_PATH = {
        c: 'M 0,9.2 C -0.4,8.7 -9.6,2.1 -9.6,-3.4 C -9.6,-7.1 -6.8,-9.5 -3.8,-9.5 C -1.8,-9.5 -0.5,-8.3 0,-7.0 C 0.5,-8.3 1.8,-9.5 3.8,-9.5 C 6.8,-9.5 9.6,-7.1 9.6,-3.4 C 9.6,2.1 0.4,8.7 0,9.2 Z',
        d: 'M 0,-10.2 L 8.2,0 L 0,10.2 L -8.2,0 Z',
        p: 'M 0,-10.0 C 0.5,-9.4 9.2,-2.2 9.2,2.7 C 9.2,5.9 6.7,7.6 4.1,7.6 C 2.4,7.6 1.2,6.7 0.7,5.7 C 0.8,7.4 1.6,8.8 3.2,9.8 L -3.2,9.8 C -1.6,8.8 -0.8,7.4 -0.7,5.7 C -1.2,6.7 -2.4,7.6 -4.1,7.6 C -6.7,7.6 -9.2,5.9 -9.2,2.7 C -9.2,-2.2 -0.5,-9.4 0,-10.0 Z',
        t: 'M 0,-9.6 C 2.8,-9.6 4.7,-7.6 4.7,-5.0 C 4.7,-3.7 4.1,-2.6 3.2,-1.8 C 4.1,-2.2 5.0,-2.4 5.9,-2.4 C 8.4,-2.4 10.2,-0.5 10.2,2.0 C 10.2,4.5 8.3,6.4 5.8,6.4 C 3.8,6.4 2.1,5.2 1.3,3.7 C 1.4,6.1 2.2,8.1 3.7,9.6 L -3.7,9.6 C -2.2,8.1 -1.4,6.1 -1.3,3.7 C -2.1,5.2 -3.8,6.4 -5.8,6.4 C -8.3,6.4 -10.2,4.5 -10.2,2.0 C -10.2,-0.5 -8.4,-2.4 -5.9,-2.4 C -5.0,-2.4 -4.1,-2.2 -3.2,-1.8 C -4.1,-2.6 -4.7,-3.7 -4.7,-5.0 C -4.7,-7.6 -2.8,-9.6 0,-9.6 Z'
    };
    const PALO_NOMBRE = { c: 'Corazones', d: 'Diamantes', p: 'Picas', t: 'Tréboles' };
    const esRojo = p => p === 'c' || p === 'd';

    // Coordenadas clásicas de los palos para cartas 2..10 dentro del marco interior ([x, y, invertido])
    const PIPS = {
        '2': [[60.4, 42, 0], [60.4, 116, 1]],
        '3': [[60.4, 40, 0], [60.4, 79, 0], [60.4, 118, 1]],
        '4': [[43.5, 42, 0], [77.3, 42, 0], [43.5, 116, 1], [77.3, 116, 1]],
        '5': [[43.5, 42, 0], [77.3, 42, 0], [60.4, 79, 0], [43.5, 116, 1], [77.3, 116, 1]],
        '6': [[43.5, 40, 0], [77.3, 40, 0], [43.5, 79, 0], [77.3, 79, 0], [43.5, 118, 1], [77.3, 118, 1]],
        '7': [[43.5, 40, 0], [77.3, 40, 0], [60.4, 59.5, 0], [43.5, 79, 0], [77.3, 79, 0], [43.5, 118, 1], [77.3, 118, 1]],
        '8': [[43.5, 40, 0], [77.3, 40, 0], [60.4, 59.5, 0], [43.5, 79, 0], [77.3, 79, 0], [60.4, 98.5, 1], [43.5, 118, 1], [77.3, 118, 1]],
        '9': [[43.5, 38, 0], [77.3, 38, 0], [43.5, 65.5, 0], [77.3, 65.5, 0], [60.4, 79, 0], [43.5, 92.5, 1], [77.3, 92.5, 1], [43.5, 120, 1], [77.3, 120, 1]],
        '10': [[43.5, 38, 0], [77.3, 38, 0], [60.4, 51.5, 0], [43.5, 65.5, 0], [77.3, 65.5, 0], [43.5, 92.5, 1], [77.3, 92.5, 1], [60.4, 106.5, 1], [43.5, 120, 1], [77.3, 120, 1]]
    };

    function crearPalo(palo, x, y, escala, color, invertido = false) {
        const rot = invertido ? ' rotate(180)' : '';
        return svgEl('path', {
            d: PALO_PATH[palo],
            fill: color,
            transform: `translate(${x},${y})${rot} scale(${escala})`
        });
    }

    function urlSeguraDiscord(url) {
        return /^https:\/\/(cdn|media)\.discordapp\.(com|net)\//.test(url || '') ? url : null;
    }

    // Dorso oscuro de ToroHax basado en el SVG original de carta-base.svg
    function crearDorsoSVG() {
        const uid = ++est.uidCarta;
        const svg = svgEl('svg', { viewBox: '0 0 120.76789 158.0752', role: 'img', 'aria-label': 'Carta oculta de El Toro' });
        const defs = svgEl('defs');
        const gBg = svgEl('linearGradient', { id: `bjd-bg-${uid}`, x1: '0', y1: '0', x2: '0', y2: '1' });
        gBg.append(
            svgEl('stop', { offset: '0%', 'stop-color': '#202528' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#101316' })
        );
        const clip = svgEl('clipPath', { id: `bjd-c-${uid}` });
        clip.append(svgEl('circle', { cx: '60.384', cy: '74', r: '27' }));
        defs.append(gBg, clip);
        svg.append(defs);

        svg.append(
            svgEl('rect', { x: '1.4', y: '1.4', width: '117.97', height: '155.28', rx: '6.5', fill: '#0f1010' }),
            svgEl('rect', { x: '2.12', y: '2.12', width: '116.53', height: '153.84', rx: '5.6', fill: `url(#bjd-bg-${uid})`, stroke: '#2fb7b7', 'stroke-width': '1.8' }),
            svgEl('path', { d: MARCO_BASE_D, transform: MARCO_TRANSFORM, fill: '#3cc4c4', opacity: '0.92' }),
            svgEl('circle', { cx: '60.384', cy: '74', r: '29.5', fill: '#172326', stroke: '#40c7c7', 'stroke-width': '2' }),
            svgEl('image', {
                href: 'logo_torohax.png', x: '37.384', y: '51', width: '46', height: '46',
                preserveAspectRatio: 'xMidYMid meet', 'clip-path': `url(#bjd-c-${uid})`
            }),
            svgEl('text', {
                x: '60.384', y: '119', 'text-anchor': 'middle', 'font-family': 'Montserrat, sans-serif',
                'font-weight': '800', 'font-size': '7.4', 'letter-spacing': '2.8', fill: '#d8f4f4'
            }, 'TOROHAX')
        );
        return svg;
    }

    // Cara blanca basada en carta-base.svg: borde rojo/negro, marco interior L, esquinas con valor + palo tradicional, y centro
    function crearCartaSVG(carta, figuras) {
        if (!carta) return crearDorsoSVG();
        const uid = ++est.uidCarta;
        const rojo = esRojo(carta.p);
        const color = rojo ? '#cc2a2a' : '#181b20';
        const marcoColor = rojo ? '#d13030' : '#22262c';
        const svg = svgEl('svg', {
            viewBox: '0 0 120.76789 158.0752',
            role: 'img',
            'aria-label': `${carta.r} de ${PALO_NOMBRE[carta.p]}`
        });

        const defs = svgEl('defs');
        const gPapel = svgEl('linearGradient', { id: `bjf-bg-${uid}`, x1: '0', y1: '0', x2: '0', y2: '1' });
        gPapel.append(
            svgEl('stop', { offset: '0%', 'stop-color': '#ffffff' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#f1f4f7' })
        );
        defs.append(gPapel);
        svg.append(defs);

        // Cuerpo blanco + borde rojo/negro + marco doble de carta-base.svg
        svg.append(
            svgEl('rect', {
                x: '2.12', y: '2.12', width: '116.53', height: '153.84', rx: '5.8',
                fill: `url(#bjf-bg-${uid})`, stroke: color, 'stroke-width': '2.6'
            }),
            svgEl('path', {
                d: MARCO_BASE_D, transform: MARCO_TRANSFORM,
                fill: marcoColor, opacity: '0.82'
            })
        );

        // Esquina superior izquierda (valor + palo tradicional en el lugar exacto del símbolo blanco de carta-base.svg)
        const fsRank = carta.r === '10' ? '14.2' : '16.5';
        const lsRank = carta.r === '10' ? '-0.6' : '0';
        const esquina = (invertida) => {
            const g = svgEl('g', invertida ? { transform: 'rotate(180 60.384 79.038)' } : {});
            g.append(
                svgEl('text', {
                    x: '21.4', y: '26.2', 'text-anchor': 'middle', 'font-family': 'Oswald, sans-serif',
                    'font-weight': '700', 'font-size': fsRank, 'letter-spacing': lsRank, fill: color
                }, carta.r),
                crearPalo(carta.p, 21.4, 36.2, 0.52, color, false)
            );
            return g;
        };
        svg.append(esquina(false), esquina(true));

        // Centro de la carta
        if (['J', 'Q', 'K'].includes(carta.r)) {
            const clipId = `bjf-clip-${uid}`;
            const clip = svgEl('clipPath', { id: clipId });
            clip.append(svgEl('circle', { cx: '60.384', cy: '76', r: '27.6' }));
            defs.append(clip);

            // Medallón circular heredado de carta-base.svg
            svg.append(
                svgEl('circle', { cx: '60.384', cy: '76', r: '30', fill: carta.r === 'J' ? '#141a1e' : '#e9edf2', stroke: color, 'stroke-width': '2.4' }),
                svgEl('circle', { cx: '60.384', cy: '76', r: '27.9', fill: 'none', stroke: '#e1bc56', 'stroke-width': '0.9', opacity: '0.85' })
            );

            let imgSrc = 'logo_torohax.png';
            let esLogo = true;
            if (carta.r === 'K' && figuras && urlSeguraDiscord(figuras.k)) { imgSrc = figuras.k; esLogo = false; }
            else if (carta.r === 'Q' && figuras && urlSeguraDiscord(figuras.q)) { imgSrc = figuras.q; esLogo = false; }

            const img = svgEl('image', esLogo
                ? { href: imgSrc, x: '37.384', y: '53', width: '46', height: '46', preserveAspectRatio: 'xMidYMid meet', 'clip-path': `url(#${clipId})` }
                : { href: imgSrc, x: '32.384', y: '48', width: '56', height: '56', preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${clipId})` }
            );
            img.addEventListener('error', () => {
                if (img.getAttribute('href') !== 'logo_torohax.png') {
                    img.setAttribute('href', 'logo_torohax.png');
                    img.setAttribute('x', '37.384'); img.setAttribute('y', '53');
                    img.setAttribute('width', '46'); img.setAttribute('height', '46');
                    img.setAttribute('preserveAspectRatio', 'xMidYMid meet');
                }
            });
            svg.append(img);

            // Etiqueta discreta debajo del medallón
            svg.append(
                svgEl('text', {
                    x: '60.384', y: '120.5', 'text-anchor': 'middle', 'font-family': 'Montserrat, sans-serif',
                    'font-weight': '800', 'font-size': '6.3', 'letter-spacing': '2.4', fill: color, opacity: '0.82'
                }, 'TOROHAX')
            );
        } else if (carta.r === 'A') {
            svg.append(
                crearPalo(carta.p, 60.384, 77, 2.05, color, false),
                svgEl('text', {
                    x: '60.384', y: '122', 'text-anchor': 'middle', 'font-family': 'Montserrat, sans-serif',
                    'font-weight': '800', 'font-size': '6.0', 'letter-spacing': '2.6', fill: color, opacity: '0.55'
                }, 'TOROHAX')
            );
        } else if (PIPS[carta.r]) {
            const esc = Number(carta.r) >= 9 ? 0.68 : 0.78;
            for (const [x, y, inv] of PIPS[carta.r]) svg.append(crearPalo(carta.p, x, y, esc, color, !!inv));
        }
        return svg;
    }

    function nodoCarta(carta, figuras) {
        const box = crear('div', 'bj-carta');
        box.append(crearCartaSVG(carta, figuras));
        return box;
    }

    // ---------- Servidor ----------
    async function pedir(ruta, cuerpo) {
        const r = await fetch(API + ruta, cuerpo ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.assign({ numericId: ID, token: TOKEN }, cuerpo))
        } : undefined);
        const d = await r.json().catch(() => ({ success: false, message: 'El servidor no respondió bien. Inténtalo de nuevo.' }));
        if (d.code === 'session') {
            localStorage.clear();
            sessionStorage.setItem('toroHaxVolver', 'blackjack.html' + location.search);
            window.location.href = 'login.html';
            throw new Error('sesión');
        }
        return d;
    }
    const avisar = msg => ThUI.alert(String(msg || 'No se pudo completar la acción.').replace(/\*\*/g, ''), { title: 'BlackJack', tone: 'error' });

    async function seguir() {
        if (est.siguiendo) return;
        est.siguiendo = true;
        while (SALA) {
            const t0 = Date.now(), version = est.s ? est.s.version : -1;
            let r;
            try {
                r = await pedir(`/api/blackjack/estado?id=${SALA}&numericId=${ID}&token=${encodeURIComponent(TOKEN)}&espera=1&conocido=${version}`);
            } catch (e) {
                if (e.message === 'sesión') return;
                await pausa(4000);
                continue;
            }
            if (!r.success) {
                if (['no_existe', 'no_es_parte'].includes(r.code)) { sinSala('Mesa cerrada', r.message); break; }
                await pausa(5000);
                continue;
            }
            if (Date.now() - t0 < 1500) est.desfase = r.sala.ahora - Date.now();
            aplicar(r.sala);
            if (r.sala.version === version) await pausa(300);
        }
        est.siguiendo = false;
    }

    async function accion(cuerpo, boton) {
        if (est.enviando) return false;
        est.enviando = true;
        if (boton) boton.disabled = true;
        try {
            const r = await pedir('/api/blackjack/accion', Object.assign({ id: SALA }, cuerpo));
            if (!r.success) { avisar(r.message); return false; }
            if (!r.sala) { SALA = ''; est.s = null; history.replaceState(null, '', 'blackjack.html'); mostrar('vInicio'); return true; }
            aplicar(r.sala);
            return true;
        } catch (e) {
            if (e.message !== 'sesión') avisar('Sin conexión con el servidor. Inténtalo de nuevo.');
            return false;
        } finally {
            est.enviando = false;
            if (boton) boton.disabled = false;
            if (est.s) pintar();
        }
    }

    async function entrar(ruta, cuerpo, boton) {
        if (boton) boton.disabled = true;
        try {
            const r = await pedir(ruta, cuerpo);
            if (!r.success) {
                if (!SALA || !r.code) return avisar(r.message);
                const titulos = { no_existe: 'Mesa no encontrada', privada: 'Mesa individual', llena: 'Mesa llena' };
                return sinSala(titulos[r.code] || 'No pudiste entrar', r.message);
            }
            SALA = r.sala.id;
            history.replaceState(null, '', r.sala.solo ? 'blackjack.html' : `blackjack.html?sala=${SALA}`);
            est.desfase = r.sala.ahora - Date.now();
            aplicar(r.sala);
            seguir();
        } catch (e) {
            if (e.message !== 'sesión') sinSala('Sin conexión', 'No pudimos conectar con el servidor. Recarga la página para intentarlo de nuevo.');
        } finally {
            if (boton) boton.disabled = false;
        }
    }

    // ---------- Estado y utilidades de vista ----------
    function mostrar(vista) {
        ['bjCargando', 'vInicio', 'vError', 'vMesa'].forEach(v => { $('#' + v).hidden = v !== vista; });
    }
    function sinSala(titulo, texto) {
        SALA = '';
        est.s = null;
        mostrar('vError');
        $('#errorTitulo').textContent = titulo;
        $('#errorTexto').textContent = texto || '';
        document.title = 'BlackJack - ToroHax';
    }
    const miJugador = () => est.s && est.s.jugadores.find(j => j.numericId === ID);

    function avatar(url, texto) {
        if (urlSeguraDiscord(url)) {
            const img = crear('img', 'bj-av');
            img.src = url;
            img.alt = '';
            img.loading = 'lazy';
            return img;
        }
        const t = String(texto || '?');
        const sp = crear('span', 'bj-av', [...t.replace(/^#/, '')][0] || '?');
        sp.style.background = COLORES[[...t].reduce((a, c) => a + c.codePointAt(0), 0) % COLORES.length];
        sp.setAttribute('aria-hidden', 'true');
        return sp;
    }

    function fraseToro(s, yo) {
        if (s.estado === 'apuestas') {
            if (yo && yo.apuesta > 0) return s.solo ? 'Apuesta lista. Cuando quieras repartimos.' : 'Apuesta confirmada. Esperando al resto de la mesa.';
            return 'Hagan sus apuestas, la mesa está abierta.';
        }
        if (s.estado === 'jugando') {
            if (s.turno === ID) return 'Tu turno. ¿Pides carta o te plantas?';
            const quien = s.jugadores.find(j => j.numericId === s.turno);
            return quien ? `Turno de ${quien.nombre}. Veamos qué hace.` : 'Repartiendo...';
        }
        if (s.estado === 'resultado') {
            if (!yo || !yo.manos.length) return s.dealer.valor && s.dealer.valor.pasado ? 'Me pasé esta vez.' : 'Mano terminada. Preparen sus apuestas.';
            if (yo.manos.some(m => m.resultado === 'blackjack')) return '¡BlackJack! Bien jugado, toro.';
            if (yo.neto > 0) return s.dealer.valor && s.dealer.valor.pasado ? 'Me pasé de 21, te llevas esta.' : 'Buena mano, te la ganaste.';
            if (yo.neto < 0) return s.dealer.valor && s.dealer.valor.blackjack ? 'BlackJack de la casa. El Toro manda.' : 'La casa siempre manda.';
            return 'Empate. Recuperas tus ToroCoins.';
        }
        return 'Bienvenido a la mesa.';
    }

    function aplicar(s) {
        if (est.s && s.id === est.s.id && s.version < est.s.version) return;
        const antesEstado = est.s ? est.s.estado : '';
        const antesCartas = est.s ? contarCartas(est.s) : 0;
        est.s = s;
        const ahoraCartas = contarCartas(s);
        if (ahoraCartas > antesCartas) sonarCarta();
        if (s.estado === 'resultado' && (antesEstado !== 'resultado' || s.ronda !== est.ultimaRonda)) {
            est.ultimaRonda = s.ronda;
            const yo = miJugador();
            if (yo && yo.manos.length) {
                if (yo.manos.some(m => m.resultado === 'blackjack')) sonarBJ();
                else if (yo.neto > 0) sonarGano();
                else if (yo.neto < 0) sonarPerdio();
            }
        }
        mostrar('vMesa');
        pintar();
    }

    function contarCartas(s) {
        return (s.dealer ? s.dealer.cartas.length : 0) + s.jugadores.reduce((a, j) => a + j.manos.reduce((b, m) => b + m.cartas.length, 0), 0);
    }

    // ---------- Pintado ----------
    function pintar() {
        const s = est.s, yo = miJugador();
        if (!s || !yo) return;

        // Barra de sala multijugador
        const bar = $('#salaBar');
        bar.hidden = s.solo;
        if (!s.solo) {
            const activos = s.jugadores.filter(j => !j.salio).length;
            $('#salaCuenta').textContent = `${activos}/${s.maxJugadores} jugadores`;
            $('#salaRonda').textContent = s.ronda ? `· Mano #${s.ronda}` : '· Esperando apuestas';
            $('#enlaceSala').value = `${location.origin}${location.pathname}?sala=${s.id}`;
        }

        // Saldo
        $('#miSaldo span').textContent = fmt(yo.saldo);

        // Mano activa propia para mostrar el "14/21" del boceto
        const manoActiva = s.estado === 'jugando' && s.turno === ID && yo.manos[s.turnoMano]
            ? yo.manos[s.turnoMano]
            : yo.manos[0] || null;
        const ptEl = $('#puntajeTexto'), subEl = $('#puntajeSub');
        ptEl.className = 'bj-puntaje';
        if (manoActiva) {
            const v = manoActiva.valor;
            ptEl.textContent = `${v.total}/21`;
            if (v.blackjack) ptEl.classList.add('bj');
            else if (v.pasado) ptEl.classList.add('pasado');
            const manoLbl = yo.manos.length > 1 ? `Mano ${(s.turno === ID ? s.turnoMano : 0) + 1}/${yo.manos.length} · ` : '';
            const totalAp = yo.manos.reduce((a, m) => a + m.apuesta, 0);
            subEl.textContent = `${manoLbl}Apuesta: ${fmt(totalAp)} TC${v.blando && !v.blackjack && !v.pasado ? ' (blando)' : ''}`;
        } else if (s.estado === 'apuestas') {
            ptEl.textContent = yo.apuesta > 0 ? `${fmt(yo.apuesta)} TC` : '0/21';
            subEl.textContent = yo.apuesta > 0 ? 'Apuesta lista en mesa' : `Apuesta (${fmt(s.apuestaMin)}–${fmt(s.apuestaMax)} TC)`;
        } else {
            ptEl.textContent = '—/21';
            subEl.textContent = 'Esperando la siguiente mano';
        }

        // Bloques del panel izquierdo
        const enJuego = s.estado === 'jugando';
        const enApuestas = s.estado === 'apuestas';
        const enResultado = s.estado === 'resultado';
        $('#bloqueJuego').hidden = !enJuego;
        $('#bloqueApuesta').hidden = !enApuestas;
        $('#bloqueResultado').hidden = !enResultado;

        if (enJuego) {
            const p = s.puede || {};
            const costoExtra = manoActiva ? manoActiva.apuesta : 0;
            $('#btnPedir').disabled = !p.pedir || est.enviando;
            $('#btnPlantarse').disabled = !p.plantarse || est.enviando;
            $('#btnDoblar').disabled = !p.doblar || est.enviando;
            $('#btnDividir').disabled = !p.dividir || est.enviando;
            $('#btnDoblar').replaceChildren(document.createTextNode('Doblar'), ...(p.doblar ? [crear('small', null, `(+${fmt(costoExtra)})`)] : []));
            $('#btnDividir').replaceChildren(document.createTextNode('Dividir'), ...(p.dividir ? [crear('small', null, `(+${fmt(costoExtra)})`)] : []));
        }

        if (enApuestas) {
            const inp = $('#inputApuesta');
            inp.min = String(s.apuestaMin);
            inp.max = String(Math.min(s.apuestaMax, Math.max(s.apuestaMin, yo.saldo || 0)));
            const btnAp = $('#btnApostar');
            btnAp.textContent = s.solo ? 'Apostar y repartir' : (yo.apuesta > 0 ? 'Actualizar apuesta' : 'Confirmar apuesta');
            btnAp.disabled = est.enviando || (yo.saldo < s.apuestaMin);
            const btnRep = $('#btnRepetirAp');
            btnRep.hidden = !(yo.ultimaApuesta && yo.ultimaApuesta >= s.apuestaMin && yo.saldo >= yo.ultimaApuesta);
            if (!btnRep.hidden) btnRep.textContent = `Repetir (${fmt(yo.ultimaApuesta)})`;
            const hayApuesta = s.jugadores.some(j => !j.salio && j.apuesta > 0);
            const btnYa = $('#btnRepartirAhora');
            btnYa.hidden = s.solo || s.lider !== ID || !hayApuesta;
            btnYa.disabled = est.enviando;
        }

        if (enResultado) {
            const badge = $('#resBadge');
            badge.className = 'bj-res-badge';
            if (!yo.manos.length) {
                badge.textContent = 'Mano terminada';
            } else if (yo.manos.some(m => m.resultado === 'blackjack') && yo.neto > 0) {
                badge.classList.add('gano');
                badge.textContent = `¡BlackJack! +${fmt(yo.neto)} TC`;
            } else if (yo.neto > 0) {
                badge.classList.add('gano');
                badge.textContent = `¡Ganaste! +${fmt(yo.neto)} TC`;
            } else if (yo.neto < 0) {
                badge.classList.add('perdio');
                badge.textContent = `Ganó El Toro (${fmt(yo.neto)} TC)`;
            } else {
                badge.classList.add('empate');
                badge.textContent = 'Empate · Apuesta devuelta';
            }
            const cap = $('#resCapNota');
            cap.hidden = !(yo.capado > 0);
            if (!cap.hidden) cap.textContent = `Tope máximo de ${fmt(s.topeTc)} TC alcanzado (${fmt(yo.capado)} TC no cupieron).`;

            const btnRepM = $('#btnRepetirMano');
            const puedeRepetir = s.solo && yo.ultimaApuesta >= s.apuestaMin && yo.saldo >= yo.ultimaApuesta;
            btnRepM.hidden = !puedeRepetir;
            btnRepM.disabled = est.enviando;
            if (puedeRepetir) btnRepM.textContent = `Repetir (${fmt(yo.ultimaApuesta)} TC)`;

            const btnNueva = $('#btnNuevaMano');
            btnNueva.hidden = !(s.solo || s.lider === ID);
            btnNueva.disabled = est.enviando;
            btnNueva.replaceChildren(icono('fa-solid fa-rotate-right'), s.solo ? ' Cambiar apuesta' : ' Siguiente ronda');
        }

        // Frase y cartas de El Toro (dealer)
        $('#toroFrase').textContent = fraseToro(s, yo);
        const dc = $('#dealerCartas');
        const firmaDealer = JSON.stringify(s.dealer.cartas) + '|' + (s.figuras.k || '') + '|' + (s.figuras.q || '');
        if (dc.dataset.firma !== firmaDealer) {
            dc.dataset.firma = firmaDealer;
            dc.replaceChildren(...s.dealer.cartas.map(c => nodoCarta(c, s.figuras)));
        }
        const dp = $('#dealerPts');
        if (s.dealer.valor) {
            dp.hidden = false;
            dp.className = 'bj-dealer-pts' + (s.dealer.valor.pasado ? ' pasado' : s.dealer.valor.blackjack ? ' bj' : '');
            dp.textContent = s.dealer.valor.parcial
                ? `El Toro muestra: ${s.dealer.valor.total}`
                : `El Toro: ${s.dealer.valor.total}${s.dealer.valor.blackjack ? ' · BlackJack' : s.dealer.valor.pasado ? ' · Se pasó' : ''}`;
        } else {
            dp.hidden = true;
        }

        // Otros jugadores (mesa 2..7)
        const otros = s.jugadores.filter(j => j.numericId !== ID);
        const boxOtros = $('#otrosJugadores');
        boxOtros.hidden = !otros.length;
        if (otros.length) {
            boxOtros.replaceChildren(...otros.map(j => {
                const card = crear('div', `bj-asiento${s.turno === j.numericId ? ' turno' : ''}${j.salio ? ' salio' : ''}`);
                const top = crear('div', 'bj-asiento-top');
                top.append(avatar(j.avatar, j.nombre), crear('span', 'bj-asiento-nom', j.nombre));
                const apTotal = j.manos.length ? j.manos.reduce((a, m) => a + m.apuesta, 0) : j.apuesta;
                if (apTotal > 0) top.append(crear('span', 'bj-asiento-ap', `${fmt(apTotal)} TC`));
                card.append(top);

                if (j.manos.length) {
                    const wrap = crear('div', 'bj-asiento-manos');
                    j.manos.forEach((m, idx) => {
                        const mm = crear('div', `bj-mini-mano${s.turno === j.numericId && s.turnoMano === idx ? ' activa' : ''}`);
                        const mc = crear('div', 'bj-mini-cartas');
                        m.cartas.forEach(c => mc.append(nodoCarta(c, s.figuras)));
                        const lbl = m.resultado
                            ? { blackjack: 'BJ 3:2', gano: 'Ganó', empate: 'Empate', perdio: m.valor.pasado ? 'Pasado' : 'Perdió' }[m.resultado]
                            : `${m.valor.total}/21`;
                        mm.append(mc, crear('span', `bj-tag${m.resultado ? ' ' + m.resultado : ''}`, lbl));
                        wrap.append(mm);
                    });
                    card.append(wrap);
                } else {
                    card.append(crear('span', 'bj-tag', j.salio ? 'Salió' : j.apuesta > 0 ? 'Listo' : s.estado === 'apuestas' ? 'Apostando...' : 'Observando'));
                }
                return card;
            }));
        }

        // Tus manos (protagonistas abajo, como en el boceto)
        const mis = $('#misManos');
        const firmaMio = JSON.stringify(yo.manos) + '|' + s.turno + '|' + s.turnoMano + '|' + (s.figuras.k || '') + '|' + (s.figuras.q || '');
        if (mis.dataset.firma !== firmaMio) {
            mis.dataset.firma = firmaMio;
            if (!yo.manos.length) {
                mis.replaceChildren(crear('div', 'bj-vacio-mesa',
                    s.estado === 'apuestas'
                        ? (yo.apuesta > 0 ? `Tu apuesta de ${fmt(yo.apuesta)} TC está en la mesa.` : 'Coloca tu apuesta en el panel para recibir tus cartas.')
                        : 'Entraste a mitad de ronda: podrás apostar en la siguiente mano.'));
            } else {
                mis.replaceChildren(...yo.manos.map((m, idx) => {
                    const activa = s.estado === 'jugando' && s.turno === ID && s.turnoMano === idx;
                    const cls = `bj-mano${activa ? ' activa' : ''}${m.resultado ? ' res-' + m.resultado : ''}`;
                    const div = crear('div', cls);
                    const cartasDiv = crear('div', 'bj-mano-cartas');
                    m.cartas.forEach(c => cartasDiv.append(nodoCarta(c, s.figuras)));
                    const pie = crear('div', 'bj-mano-pie');
                    pie.append(crear('b', null, `${m.valor.total}/21`), crear('span', null, `${fmt(m.apuesta)} TC`));
                    if (m.doblada) pie.append(crear('span', 'bj-tag', 'x2'));
                    if (m.resultado) {
                        const txtRes = { blackjack: 'BlackJack 3:2', gano: 'Ganaste', empate: 'Empate', perdio: m.valor.pasado ? 'Te pasaste' : 'Perdiste' }[m.resultado];
                        pie.append(crear('span', `bj-tag ${m.resultado}`, txtRes));
                    } else if (m.estado === 'pasado') {
                        pie.append(crear('span', 'bj-tag perdio', 'Te pasaste'));
                    } else if (m.estado === 'plantado') {
                        pie.append(crear('span', 'bj-tag', 'Plantado'));
                    } else if (m.estado === 'blackjack') {
                        pie.append(crear('span', 'bj-tag blackjack', 'BlackJack'));
                    }
                    div.append(cartasDiv, pie);
                    return div;
                }));
            }
        }

        document.title = s.estado === 'jugando' && s.turno === ID ? '¡Tu turno! - BlackJack' : 'BlackJack - ToroHax';
        tic();
    }

    function tic() {
        const s = est.s, el = $('#reloj');
        if (!s || !s.hasta || (s.solo && s.estado !== 'jugando')) { el.hidden = true; return; }
        const ms = Math.max(0, s.hasta - (Date.now() + est.desfase));
        if (ms <= 0) { el.hidden = true; return; }
        el.hidden = false;
        const seg = Math.ceil(ms / 1000);
        el.querySelector('span').textContent = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
        el.classList.toggle('poco', seg <= 8);
    }
    setInterval(tic, 250);

    function actualizarBotonSonido() {
        const b = $('#btnSonido');
        b.replaceChildren(icono(est.sonido ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark'), est.sonido ? ' Sonido' : ' Silencio');
    }
    actualizarBotonSonido();

    // ---------- Eventos ----------
    const crearSolo = b => { SALA = ''; entrar('/api/blackjack/crear', { solo: true }, b); };
    const crearMulti = b => { SALA = ''; entrar('/api/blackjack/crear', { solo: false }, b); };
    $('#btnSolo').addEventListener('click', e => crearSolo(e.currentTarget));
    $('#btnCrearSala').addEventListener('click', e => crearMulti(e.currentTarget));
    $('#btnErrSolo').addEventListener('click', e => crearSolo(e.currentTarget));
    $('#btnErrSala').addEventListener('click', e => crearMulti(e.currentTarget));

    document.querySelectorAll('[data-sumar]').forEach(b => b.addEventListener('click', () => {
        const s = est.s, yo = miJugador();
        if (!s || !yo) return;
        const inp = $('#inputApuesta');
        const max = Math.min(s.apuestaMax, yo.saldo || 0);
        if (b.dataset.sumar === 'max') { inp.value = String(Math.max(s.apuestaMin, max)); return; }
        const actual = Math.max(0, Math.floor(Number(inp.value) || 0));
        inp.value = String(Math.min(max || s.apuestaMax, actual + Number(b.dataset.sumar)));
    }));
    $('#btnLimpiarAp').addEventListener('click', () => { $('#inputApuesta').value = String(est.s ? est.s.apuestaMin : 50); });
    $('#btnRepetirAp').addEventListener('click', () => {
        const yo = miJugador();
        if (yo && yo.ultimaApuesta) $('#inputApuesta').value = String(yo.ultimaApuesta);
    });
    $('#btnApostar').addEventListener('click', e => {
        const s = est.s;
        if (!s) return;
        const monto = Math.floor(Number($('#inputApuesta').value));
        accion({ accion: 'apostar', monto, repartir: s.solo }, e.currentTarget);
    });
    $('#btnRepartirAhora').addEventListener('click', e => accion({ accion: 'repartir' }, e.currentTarget));
    $('#btnPedir').addEventListener('click', e => accion({ accion: 'pedir' }, e.currentTarget));
    $('#btnPlantarse').addEventListener('click', e => accion({ accion: 'plantarse' }, e.currentTarget));
    $('#btnDoblar').addEventListener('click', e => accion({ accion: 'doblar' }, e.currentTarget));
    $('#btnDividir').addEventListener('click', e => accion({ accion: 'dividir' }, e.currentTarget));
    $('#btnRepetirMano').addEventListener('click', e => {
        const yo = miJugador();
        if (yo && yo.ultimaApuesta) accion({ accion: 'apostar', monto: yo.ultimaApuesta, repartir: true }, e.currentTarget);
    });
    $('#btnNuevaMano').addEventListener('click', e => accion({ accion: 'siguiente' }, e.currentTarget));

    $('#btnSonido').addEventListener('click', () => {
        est.sonido = !est.sonido;
        localStorage.setItem('toroHaxBJSonido', est.sonido ? '1' : '0');
        actualizarBotonSonido();
    });
    $('#btnSalir').addEventListener('click', async e => {
        const enMano = est.s && est.s.estado === 'jugando' && (miJugador() || {}).manos.length > 0;
        const ok = await ThUI.confirm(
            enMano ? 'Tienes una mano en curso: si sales ahora, tus cartas se plantarán automáticamente y recibirás el pago si ganas.' : '¿Salir de la mesa de BlackJack?',
            { title: 'Salir de la mesa', okText: 'Salir', danger: true }
        );
        if (ok) accion({ accion: 'salir' }, e.currentTarget);
    });
    $('#btnCopiar').addEventListener('click', async e => {
        const b = e.currentTarget, inp = $('#enlaceSala');
        try { await navigator.clipboard.writeText(inp.value); } catch (err) { inp.select(); document.execCommand('copy'); }
        b.replaceChildren(icono('fa-solid fa-check'), ' Copiado');
        setTimeout(() => b.replaceChildren(icono('fa-regular fa-copy'), ' Copiar'), 1800);
    });

    if (SALA) entrar('/api/blackjack/unirse', { id: SALA });
    else mostrar('vInicio');
})();

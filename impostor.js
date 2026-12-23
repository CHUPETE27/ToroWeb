// Impostor en la página (impostor.html?sala=<id>). La sala vive en la RAM de bot.js (bloque IMPOSTOR, rutas /api/impostor/*): turnos,
// votos y quién es impostor se deciden allá; aquí solo se muestra lo que el servidor deja ver y se manda cada acción.
// Nicks, palabras y mensajes van siempre como texto (textContent), nunca como HTML.
(() => {
    'use strict';
    const API = 'https://torobot-izu5.onrender.com';
    const ID = Number(localStorage.getItem('toroHaxLoggedId'));
    const TOKEN = localStorage.getItem('toroHaxToken');
    if (!ID || !TOKEN) return; // el <head> ya mandó al login
    let SALA = (new URLSearchParams(location.search).get('sala') || '').toLowerCase();
    if (!/^[0-9a-f]{16}$/.test(SALA)) SALA = '';

    const $ = s => document.querySelector(s);
    const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
    const icono = nombre => { const i = crear('i', nombre); i.setAttribute('aria-hidden', 'true'); return i; };
    const pausa = ms => new Promise(r => setTimeout(r, ms));
    const limpiar = t => String(t || '').replace(/\*\*/g, '');
    const PALABRA = /^[\p{L}\p{N}]+$/u;
    const COLORES = ['#5dc8e8', '#2df2c1', '#f1c40f', '#e67e22', '#9b59b6', '#e74c3c', '#1abc9c', '#3498db', '#ecf0f1', '#f39c12'];

    const est = { s: null, chat: [], chatDesde: 0, partida: -1, desfase: 0, tab: 'palabras', vistoChat: 0, vistoPalabras: 0, estadoAntes: '', ticUltimo: 0, enviando: false, siguiendo: false };

    // ---------- Sonidos (Web Audio, sin archivos, como el duelo) ----------
    const sonido = (() => {
        let ctx = null, salida = null;
        let activo = localStorage.getItem('toroHaxImpostorSonido') !== '0';
        function audio() {
            if (!activo) return false;
            if (!ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return false;
                ctx = new AC();
                salida = ctx.createGain();
                salida.gain.value = 0.5;
                salida.connect(ctx.destination);
            }
            // El navegador no deja sonar hasta el primer clic o tecla: lo de antes se pierde (en cola, sonaría todo junto al despertar)
            if (ctx.state !== 'running') ctx.resume().catch(() => {});
            return ctx.state === 'running';
        }
        function tono(t0, hz, dur, tipo, vol, hasta) {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = tipo;
            o.frequency.setValueAtTime(hz, t0);
            if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            o.connect(g).connect(salida);
            o.start(t0);
            o.stop(t0 + dur + 0.05);
        }
        const notas = (hz, paso, dur, tipo, vol) => () => { if (audio()) hz.forEach((h, i) => tono(ctx.currentTime + i * paso, h, dur, tipo, vol)); };
        return {
            get activo() { return activo; },
            alternar() { activo = !activo; localStorage.setItem('toroHaxImpostorSonido', activo ? '1' : '0'); audio(); },
            despertar: audio,
            miTurno: notas([784, 1047, 1319, 1047, 1319], 0.12, 0.35, 'triangle', 0.5),
            otroTurno: notas([523, 659], 0.09, 0.18, 'triangle', 0.22),
            empieza: notas([220, 277, 330, 440], 0.13, 0.5, 'triangle', 0.3),
            votacion: notas([880, 660, 880, 660], 0.16, 0.25, 'triangle', 0.35),
            empate: notas([440, 440], 0.2, 0.22, 'triangle', 0.3),
            eliminado() { if (audio()) { tono(ctx.currentTime, 330, 0.7, 'sawtooth', 0.22, 80); tono(ctx.currentTime, 130, 0.5, 'sine', 0.6, 45); } },
            victoria: notas([523, 659, 784, 1047, 1319], 0.13, 0.5, 'triangle', 0.35),
            derrota: notas([392, 370, 330, 262], 0.22, 0.5, 'triangle', 0.35),
            tic: notas([1200], 0, 0.05, 'square', 0.12)
        };
    })();
    // Lo que cambió entre dos estados; al cargar la página (sin estado anterior) no suena nada
    function sonar(antes, s) {
        if (!antes) return;
        if (s.estado === 'palabras') {
            const turno = x => `${x.partida}:${x.ciclo}:${x.ronda}:${x.turno}`;
            if (antes.estado !== 'palabras' || turno(antes) !== turno(s)) (s.turno === ID ? sonido.miTurno : sonido.otroTurno)();
        } else if (antes.estado !== s.estado) {
            if (s.estado === 'preparando') sonido.empieza();
            else if (s.estado === 'votacion') sonido.votacion();
            else if (s.estado === 'resultado') (s.eliminados[s.eliminados.length - 1].numericId == null ? sonido.empate : sonido.eliminado)();
            else if (s.estado === 'fin') ((s.ganador === 'impostores') === s.soyImpostor ? sonido.victoria : sonido.derrota)();
        }
    }

    // ---------- Servidor ----------
    async function pedir(ruta, cuerpo) {
        const r = await fetch(API + ruta, cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.assign({ numericId: ID, token: TOKEN }, cuerpo)) } : undefined);
        const d = await r.json().catch(() => ({ success: false, message: 'El servidor no respondió bien. Inténtalo de nuevo.' }));
        if (d.code === 'session') {
            localStorage.clear();
            sessionStorage.setItem('toroHaxVolver', 'impostor.html' + location.search);
            window.location.href = 'login.html';
            throw new Error('sesión');
        }
        return d;
    }
    function avisar(msg) { ThUI.alert(limpiar(msg) || 'No se pudo.', { title: 'Impostor', tone: 'error' }); }

    async function seguir() {
        if (est.siguiendo) return;
        est.siguiendo = true;
        while (SALA) {
            const t0 = Date.now(), version = est.s ? est.s.version : -1;
            let r;
            try {
                r = await pedir(`/api/impostor/estado?id=${SALA}&numericId=${ID}&token=${encodeURIComponent(TOKEN)}&espera=1&conocido=${version}&chatDesde=${est.chatDesde}`);
            } catch (e) {
                if (e.message === 'sesión') return;
                await pausa(4000);
                continue;
            }
            if (!r.success) {
                if (['no_existe', 'no_es_parte'].includes(r.code)) { sinSala('No estás en esta sala', r.message); break; }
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
            const r = await pedir('/api/impostor/accion', Object.assign({ id: SALA, chatDesde: est.chatDesde }, cuerpo));
            if (!r.success) { avisar(r.message); return false; }
            if (!r.sala) { window.location.href = 'juegos.html'; return true; }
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
                return sinSala({ no_existe: 'Sala no encontrada', salio: 'Saliste de esta partida', en_juego: 'La partida ya empezó', llena: 'La sala está llena' }[r.code] || 'No pudiste entrar', r.message);
            }
            SALA = r.sala.id;
            history.replaceState(null, '', `impostor.html?sala=${SALA}`);
            est.desfase = r.sala.ahora - Date.now();
            aplicar(r.sala);
            seguir();
        } catch (e) {
            if (e.message !== 'sesión') sinSala('Sin conexión', 'No pudimos hablar con el servidor. Recarga la página para intentarlo de nuevo.');
        } finally { if (boton) boton.disabled = false; }
    }

    // ---------- Estado ----------
    function aplicar(s) {
        if (s.partida !== est.partida || s.estado === 'lobby') { est.chat = []; est.vistoChat = 0; est.vistoPalabras = 0; }
        est.partida = s.partida;
        s.chat.forEach(m => { if (m.n > est.chatDesde) { est.chat.push(m); est.chatDesde = m.n; } });
        // Una respuesta vieja (la espera larga y una acción se cruzan) no pisa una más nueva
        if (est.s && s.partida === est.s.partida && s.version < est.s.version) return;
        if (s.estado !== est.estadoAntes) {
            if (s.estado === 'votacion') est.tab = 'chat';
            else if (['preparando', 'palabras'].includes(s.estado)) est.tab = 'palabras';
            est.estadoAntes = s.estado;
        }
        const antes = est.s;
        est.s = s;
        pintar();
        sonar(antes, s);
    }
    function sinSala(titulo, texto) {
        SALA = '';
        est.s = null;
        mostrar('vError');
        $('#errorTitulo').textContent = titulo;
        $('#errorTexto').textContent = limpiar(texto);
        document.title = 'Impostor - ToroHax';
    }
    function mostrar(vista) {
        const el = $('#' + vista);
        if (!el.hidden) return;
        ['imCargando', 'vInicio', 'vError', 'vLobby', 'vJuego'].forEach(v => { $('#' + v).hidden = v !== vista; });
        if (window.scrollY > el.getBoundingClientRect().top + window.scrollY) el.scrollIntoView({ block: 'start' }); // al empezar o volver al lobby, que se vea desde arriba
    }
    const jugador = n => est.s && est.s.jugadores.find(j => j.numericId === n);
    const nombre = n => (jugador(n) || {}).nombre || `#${n}`;
    const restante = () => est.s && est.s.hasta ? Math.max(0, est.s.hasta - (Date.now() + est.desfase)) : 0;
    const numRonda = (ciclo, ronda) => (ciclo - 1) * est.s.config.rondas + ronda; // las rondas, seguidas entre votaciones
    const reloj = ms => { const seg = Math.ceil(ms / 1000); return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`; };

    // Foto de Discord o la inicial del nick
    function avatar(url, texto, clase = 'im-av') {
        if (/^https:\/\/(cdn|media)\.discordapp\.(com|net)\//.test(url || '')) {
            const img = crear('img', clase);
            img.src = url;
            img.alt = '';
            img.loading = 'lazy';
            return img;
        }
        const t = String(texto || '?');
        const span = crear('span', clase, [...t.replace(/^#/, '')][0] || '?');
        span.style.background = COLORES[[...t].reduce((a, c) => a + c.codePointAt(0), 0) % COLORES.length];
        span.style.color = '#111';
        span.setAttribute('aria-hidden', 'true');
        return span;
    }

    function pintar() {
        const s = est.s;
        if (!s) return;
        if (s.estado === 'lobby') { mostrar('vLobby'); pintarLobby(); }
        else { mostrar('vJuego'); pintarJuego(); }
        const miTurno = s.estado === 'palabras' && s.turno === ID;
        document.title = miTurno ? '¡Tu turno! - Impostor' : s.estado === 'votacion' && s.miVoto == null && (jugador(ID) || {}).vivo ? '¡A votar! - Impostor' : 'Impostor - ToroHax';
        tic();
    }

    // ---------- Lobby ----------
    function opcion(texto, detalle, activa, puede, alElegir) {
        const b = crear('button', 'im-op');
        b.type = 'button';
        b.append(crear('span', null, texto));
        if (detalle) b.append(crear('small', null, detalle));
        b.setAttribute('aria-pressed', String(activa));
        b.disabled = !puede || est.enviando;
        if (puede) b.addEventListener('click', () => { if (!activa) alElegir(b); });
        return b;
    }
    function pintarLobby() {
        const s = est.s, lider = s.lider === ID;
        $('#enlace').value = `${location.origin}${location.pathname}?sala=${s.id}`;
        $('#cuentaLobby').textContent = `${s.jugadores.length}/${s.maximo}`;
        $('#lobbyJugadores').replaceChildren(...s.jugadores.map(j => {
            const li = crear('li'), nom = crear('span', 'nom', j.nombre);
            nom.append(crear('small', null, `#${j.numericId}`));
            li.append(avatar(j.avatar, j.nombre), nom);
            if (j.numericId === s.lider) { const t = crear('span', 'im-tag lider'); t.append(icono('fa-solid fa-crown'), ' Líder'); li.append(t); }
            if (j.numericId === ID) li.append(crear('span', 'im-tag', 'Tú'));
            if (!j.presente) li.append(crear('span', 'im-tag', 'Ausente'));
            return li;
        }));
        $('#cfgQuien').textContent = lider ? 'Eres el líder: elige y empieza cuando estén todos.' : `La configura ${nombre(s.lider)}, el líder.`;
        const c = s.config, cambiar = cuerpo => b => accion(Object.assign({ accion: 'config' }, cuerpo), b);
        $('#cfgModo').replaceChildren(...s.modos.map(m => opcion(m.nombre, m.detalle, c.modo === m.id, lider, cambiar({ modo: m.id }))));
        $('#cfgImpostores').replaceChildren(...[1, 2, 3].map(n => opcion(String(n), null, c.impostores === n, lider, cambiar({ impostores: n }))));
        $('#cfgRondas').replaceChildren(...[1, 2].map(n => opcion(String(n), null, c.rondas === n, lider, cambiar({ rondas: n }))));
        const falta = $('#falta');
        falta.textContent = s.empezando ? 'Eligiendo al jugador secreto…' : s.falta || (lider ? 'Todo listo: puedes empezar.' : `Todo listo: esperando que ${nombre(s.lider)} empiece.`);
        falta.className = `im-falta${!s.falta && !s.empezando ? ' ok' : ''}`;
        const empezar = $('#btnEmpezar');
        empezar.hidden = !lider;
        empezar.disabled = !!s.falta || s.empezando || est.enviando;
    }

    // ---------- Partida ----------
    const OJOS_IMPOSTOR = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#cc2a2a"/>'
        + '<path d="M18 36 L44 47 L41 57 L21 51 Z" fill="#111"/><path d="M82 36 L56 47 L59 57 L79 51 Z" fill="#111"/>'
        + '<path d="M33 76 Q50 64 67 76" stroke="#111" stroke-width="6" fill="none" stroke-linecap="round"/></svg>';

    function pintarCarta() {
        const s = est.s, carta = $('#carta'), sec = s.secreto;
        carta.replaceChildren();
        carta.className = 'box im-carta';
        if (s.soyImpostor && !sec) {
            carta.classList.add('impostor');
            const foto = crear('div', 'im-foto');
            foto.innerHTML = OJOS_IMPOSTOR; // SVG fijo, sin datos de nadie
            carta.append(foto, crear('div', 'etiqueta', 'Tu papel'), crear('div', 'nick', 'Impostor'),
                crear('p', null, 'No sabes quién es el jugador secreto. Lee las palabras de los demás y disimula.'));
            return;
        }
        if (!sec) return;
        const foto = avatar(sec.avatar, sec.nombre, 'im-foto');
        const disc = crear('div', 'im-discord');
        disc.append(icono('fa-brands fa-discord'), sec.discord || 'Sin Discord');
        const nick = crear('div', 'nick', sec.nombre);
        const perfil = crear('button', 'im-btn gris');
        perfil.type = 'button';
        perfil.append(icono('fa-solid fa-chart-pie'), ' Ver gráficos');
        perfil.addEventListener('click', () => ToroPerfil.abrir(sec.numericId, { soloGraficos: true }));
        carta.append(foto, crear('div', 'etiqueta', s.soyImpostor ? 'El jugador secreto era' : 'Jugador secreto'), disc, nick, perfil);
    }

    function pintarBarra() {
        const s = est.s, t = $('#estadoTexto'), yo = jugador(ID) || {};
        const vivos = s.jugadores.filter(j => j.vivo);
        let titulo = '', sub = '';
        if (s.estado === 'preparando') { titulo = s.soyImpostor ? 'Eres impostor: disimula.' : 'Memoriza al jugador secreto.'; sub = 'La primera ronda empieza en'; }
        else if (s.estado === 'palabras') {
            titulo = s.turno === ID ? '¡Tu turno! Escribe una palabra.' : `Turno de ${nombre(s.turno)}`;
            sub = `Ronda ${numRonda(s.ciclo, s.ronda)} · ${s.ronda < s.config.rondas ? 'queda otra antes de votar' : 'después se vota'}`;
        } else if (s.estado === 'votacion') {
            titulo = !yo.vivo ? 'Votación en curso' : s.miVoto == null ? 'Vota a quién eliminar' : `Votaste a ${nombre(s.miVoto)}`;
            sub = `Votaron ${vivos.filter(j => j.voto).length} de ${vivos.length}. Puedes cambiar tu voto hasta que termine.`;
        } else if (s.estado === 'resultado') {
            const e = s.eliminados[s.eliminados.length - 1];
            titulo = !e || e.numericId == null ? 'Empate: nadie fue eliminado.' : `${nombre(e.numericId)} fue eliminado: ${e.impostor ? 'era impostor.' : 'no era impostor.'}`;
            sub = 'La siguiente ronda empieza en';
        } else if (s.estado === 'fin') {
            const malos = s.jugadores.filter(j => j.impostor).map(j => j.nombre);
            titulo = s.ganador === 'impostores' ? '¡Ganan los impostores!' : '¡Ganan los inocentes!';
            sub = `${malos.length === 1 ? 'El impostor era' : 'Los impostores eran'} ${malos.join(', ')}.`;
        }
        if (!yo.vivo && s.estado !== 'fin') sub += yo.salio ? ' Saliste de la partida.' : ' Estás eliminado: solo puedes leer.';
        if (s.estado === 'fin' && s.lider !== ID) sub += ` Esperando que ${nombre(s.lider)} arme otra.`;
        t.replaceChildren(document.createTextNode(titulo), crear('small', null, sub));
        const barra = $('#barra');
        barra.className = `box im-barra${s.estado === 'fin' ? (s.ganador === 'impostores' ? ' malos' : ' buenos') : ''}`;
        const otra = $('#btnOtra');
        otra.hidden = !(s.estado === 'fin' && s.lider === ID);
        otra.disabled = est.enviando;
    }

    function pintarJugadores() {
        const s = est.s, votando = s.estado === 'votacion', yoVivo = (jugador(ID) || {}).vivo;
        const vivos = s.jugadores.filter(j => j.vivo).length;
        $('#tituloJugadores').lastChild.textContent = votando ? 'Votación' : 'Jugadores';
        const lista = [...s.jugadores].sort((a, b) => (b.vivo - a.vivo) || (s.orden.indexOf(a.numericId) - s.orden.indexOf(b.numericId)));
        $('#juegoJugadores').replaceChildren(...lista.map(j => {
            const li = crear('li');
            const puede = votando && yoVivo && j.vivo;
            const item = crear(puede ? 'button' : 'div', 'im-voto');
            if (puede) {
                item.type = 'button';
                item.disabled = est.enviando;
                item.setAttribute('aria-pressed', String(s.miVoto === j.numericId));
                item.setAttribute('aria-label', `Votar a ${j.nombre}`);
                item.addEventListener('click', () => { if (s.miVoto !== j.numericId) accion({ accion: 'votar', a: j.numericId }); });
            }
            if (votando && s.miVoto === j.numericId) item.classList.add('elegido');
            if (s.estado === 'palabras' && s.turno === j.numericId) item.classList.add('turno');
            if (!j.vivo) item.classList.add('fuera');
            const nom = crear('span', 'nom', j.nombre);
            if (j.numericId === ID) nom.append(crear('small', null, '(tú)'));
            item.append(avatar(j.avatar, j.nombre), nom);
            if (votando && j.vivo) {
                if (j.voto) { const ya = crear('span', 'ya'); ya.append(icono('fa-solid fa-check')); ya.title = 'Ya votó'; item.append(ya); }
                item.append(crear('span', 'cuenta', `${j.votos}/${vivos}`));
            }
            if (s.estado === 'palabras' && s.turno === j.numericId) item.append(icono('fa-solid fa-pen'));
            if (j.impostor === true) item.append(crear('span', 'im-tag malo', 'Impostor'));
            else if (j.impostor === false && !j.vivo) item.append(crear('span', 'im-tag bueno', 'Inocente'));
            if (j.salio) item.append(crear('span', 'im-tag', 'Salió'));
            else if (!j.vivo && j.impostor == null) item.append(crear('span', 'im-tag', 'Eliminado'));
            li.append(item);
            return li;
        }));
    }

    // Las palabras de cada ronda, con el resultado de cada votación en su lugar
    function lineaPalabras() {
        const s = est.s, partes = [];
        let antes = '';
        for (let c = 1; c <= Math.max(s.ciclo, 1); c++) {
            s.palabras.filter(p => p.ciclo === c).forEach(p => {
                const clave = `${p.ciclo}:${p.ronda}`;
                if (clave !== antes) { partes.push(crear('div', 'im-sep', `Ronda ${numRonda(p.ciclo, p.ronda)}`)); antes = clave; }
                const b = burbuja(p.de, null);
                if (p.palabra == null) b.querySelector('.burbuja').append(crear('span', 'nada', 'No escribió a tiempo'));
                else b.querySelector('.burbuja').append(crear('b', null, p.palabra));
                partes.push(b);
            });
            const e = s.eliminados.find(x => x.ciclo === c);
            if (e) {
                partes.push(crear('div', `im-res${e.numericId == null ? '' : e.impostor ? ' malo' : ' bueno'}`,
                    e.numericId == null ? `🗳️ Votación ${c}: empate, nadie sale.` : `🗳️ ${nombre(e.numericId)} fue eliminado: ${e.impostor ? 'era impostor' : 'no era impostor'}.`));
            }
        }
        if (!partes.length) partes.push(crear('div', 'im-vacio', s.estado === 'preparando' ? 'Mira tu carta: en unos segundos empieza la primera ronda.' : 'Todavía no hay palabras.'));
        return partes;
    }
    function lineaChat() {
        const partes = [];
        let ciclo = 0;
        est.chat.forEach(m => {
            if (m.ciclo !== ciclo) { partes.push(crear('div', 'im-sep', `Votación ${m.ciclo}`)); ciclo = m.ciclo; }
            const b = burbuja(m.de, null);
            b.querySelector('.burbuja').append(document.createTextNode(m.texto));
            partes.push(b);
        });
        if (!partes.length) partes.push(crear('div', 'im-vacio', est.s.estado === 'votacion' ? 'Nadie ha escrito todavía.' : 'El chat se abre durante la votación.'));
        return partes;
    }
    function burbuja(de) {
        const j = jugador(de) || { nombre: `#${de}` };
        const fila = crear('div', `im-msj${de === ID ? ' mio' : ''}`), caja = crear('div', 'burbuja');
        caja.append(crear('small', null, de === ID ? 'Tú' : j.nombre));
        fila.append(avatar(j.avatar, j.nombre), caja);
        return fila;
    }

    function pintarFeed() {
        const s = est.s, feed = $('#feed');
        const abajo = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60;
        const enChat = est.tab === 'chat';
        if (enChat) est.vistoChat = est.chat.length; else est.vistoPalabras = s.palabras.length + s.eliminados.length;
        $('#tabPalabras').setAttribute('aria-selected', String(!enChat));
        $('#tabChat').setAttribute('aria-selected', String(enChat));
        const punto = (tab, hay) => { const p = tab.querySelector('.punto'); if (hay && !p) tab.append(crear('span', 'punto')); if (!hay && p) p.remove(); };
        punto($('#tabChat'), !enChat && est.chat.length > est.vistoChat);
        punto($('#tabPalabras'), enChat && s.palabras.length + s.eliminados.length > est.vistoPalabras);
        const firma = `${est.tab}|${s.estado}|${s.partida}|${s.palabras.length}|${s.eliminados.length}|${est.chatDesde}|${s.jugadores.map(j => j.avatar ? 1 : 0).join('')}`;
        if (feed.dataset.firma !== firma) {
            feed.dataset.firma = firma;
            feed.replaceChildren(...(enChat ? lineaChat() : lineaPalabras()));
            if (abajo || feed.dataset.tab !== est.tab) feed.scrollTop = feed.scrollHeight;
            feed.dataset.tab = est.tab;
        }

        // Qué se puede escribir aquí
        const yo = jugador(ID) || {}, form = $('#formEscribir'), nota = $('#notaEscribir'), entrada = $('#entrada');
        let modo = '', texto = '';
        if (!enChat) {
            if (s.estado === 'palabras' && s.turno === ID) modo = 'palabra';
            else texto = !yo.vivo && s.estado !== 'fin' ? 'Estás eliminado: solo puedes leer.' : s.estado === 'palabras' ? `Turno de ${nombre(s.turno)}.` : s.estado === 'votacion' ? 'Ahora se vota: el chat está en la otra pestaña.' : s.estado === 'fin' ? 'La partida terminó.' : 'Espera la ronda de palabras.';
        } else if (s.estado === 'votacion' && yo.vivo) modo = 'chat';
        else texto = !yo.vivo && s.estado !== 'fin' ? 'Estás eliminado: solo puedes leer.' : 'El chat se abre durante la votación.';
        form.hidden = !modo;
        nota.hidden = !!modo;
        nota.textContent = texto;
        if (form.dataset.modo !== modo) {
            form.dataset.modo = modo;
            entrada.value = '';
            entrada.maxLength = modo === 'palabra' ? 24 : 200;
            entrada.placeholder = modo === 'palabra' ? 'Una sola palabra, sin espacios' : 'Escribe al resto (solo durante la votación)';
            if (modo === 'palabra') entrada.focus({ preventScroll: true });
        }
    }

    function pintarJuego() { pintarBarra(); pintarJugadores(); pintarFeed(); pintarCarta(); }

    // ---------- Reloj ----------
    function tic() {
        const s = est.s, r = $('#reloj');
        if (!s || s.estado === 'lobby' || s.estado === 'fin' || !s.hasta) { r.textContent = ''; return; }
        const ms = restante();
        r.textContent = reloj(ms);
        r.classList.toggle('poco', ms <= 10000);
        // Los últimos 10 s, solo a quien le falta escribir o votar
        const seg = Math.ceil(ms / 1000);
        const falta = s.estado === 'palabras' ? s.turno === ID : s.estado === 'votacion' && s.miVoto == null && (jugador(ID) || {}).vivo;
        if (falta && seg <= 10 && seg > 0 && seg !== est.ticUltimo) { est.ticUltimo = seg; sonido.tic(); }
    }
    setInterval(tic, 250);

    // ---------- Controles ----------
    document.querySelectorAll('[data-crear]').forEach(b => b.addEventListener('click', () => { SALA = ''; entrar('/api/impostor/crear', {}, b); }));
    document.querySelectorAll('[data-salir]').forEach(b => b.addEventListener('click', async () => {
        const enJuego = est.s && !['lobby', 'fin'].includes(est.s.estado);
        const ok = await ThUI.confirm(enJuego ? 'Si sales ahora quedas fuera de esta partida hasta que el líder la reinicie.' : '¿Salir de la sala?',
            { title: 'Salir', okText: 'Salir', danger: true });
        if (ok) accion({ accion: 'salir' }, b);
    }));
    $('#btnEmpezar').addEventListener('click', e => accion({ accion: 'empezar' }, e.currentTarget));
    $('#btnOtra').addEventListener('click', e => accion({ accion: 'reiniciar' }, e.currentTarget));
    function pintarSonido() {
        const b = $('#btnSonido');
        b.setAttribute('aria-pressed', String(sonido.activo));
        b.replaceChildren(icono(`fa-solid ${sonido.activo ? 'fa-volume-high' : 'fa-volume-xmark'}`));
    }
    pintarSonido();
    $('#btnSonido').addEventListener('click', () => { sonido.alternar(); pintarSonido(); });
    ['click', 'keydown'].forEach(e => document.addEventListener(e, () => sonido.despertar(), { passive: true }));
    $('#btnCopiar').addEventListener('click', async e => {
        const b = e.currentTarget, enlace = $('#enlace');
        try { await navigator.clipboard.writeText(enlace.value); } catch (err) { enlace.select(); document.execCommand('copy'); }
        b.replaceChildren(icono('fa-solid fa-check'), ' Copiado');
        setTimeout(() => b.replaceChildren(icono('fa-regular fa-copy'), ' Copiar'), 1800);
    });
    $('#tabPalabras').addEventListener('click', () => { est.tab = 'palabras'; pintar(); });
    $('#tabChat').addEventListener('click', () => { est.tab = 'chat'; pintar(); });
    $('#formEscribir').addEventListener('submit', async e => {
        e.preventDefault();
        const entrada = $('#entrada'), modo = e.currentTarget.dataset.modo, texto = entrada.value.normalize('NFC').trim();
        if (!texto) return;
        if (modo === 'palabra' && !PALABRA.test(texto)) return avisar('Escribe una sola palabra: sin espacios, "_" ni símbolos.');
        if (await accion(modo === 'palabra' ? { accion: 'palabra', palabra: texto } : { accion: 'chat', texto }, $('#btnEnviar'))) {
            entrada.value = '';
            if (modo === 'chat') entrada.focus({ preventScroll: true });
        }
    });

    if (SALA) entrar('/api/impostor/unirse', { id: SALA });
    else mostrar('vInicio');
})();

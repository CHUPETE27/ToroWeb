// Ruleta Toro en la página (ruleta.html?id=<id>, /tororuleta modo:página o retando desde juegos.html). El duelo vive en bot.js (bloque
// RULETA TORO, rutas /api/ruleta-toro/*): balas, turnos y apuestas se deciden allá; aquí se muestra y se manda cada acción. Del tambor
// solo llega cuántas balas quedan. Tú siempre a la izquierda. Nicks y textos del servidor van siempre como texto
(() => {
    'use strict';
    const API = 'https://torobot-izu5.onrender.com';
    const ID = localStorage.getItem('toroHaxLoggedId'), TOKEN = localStorage.getItem('toroHaxToken');
    if (!ID || !TOKEN) return; // el <head> ya mandó al login
    const DUELO = (new URLSearchParams(location.search).get('id') || '').toLowerCase();
    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

    const $ = s => document.querySelector(s);
    const crear = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
    const icono = clase => { const i = crear('i', clase); i.setAttribute('aria-hidden', 'true'); return i; };
    const pausa = ms => new Promise(r => setTimeout(r, ms));
    const fmt = n => Number(n || 0).toLocaleString('es-CL');
    const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const limpiar = t => String(t || '').replace(/\*\*/g, '').replace(/\\(.)/g, '$1').replace(/\p{Extended_Pictographic}\uFE0F?\s*/gu, '');
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

    // d: lo último mostrado; ultima: lo último recibido (llega mientras se anima); vista: la última jugada mostrada
    const est = { d: null, ultima: null, clave: '', desfase: 0, vista: 0, animando: false, enviando: false, finMostrado: false, ticUltimo: 0,
        album: null, mia: null, cartasListas: false };

    // ---------- Sonidos (Web Audio, sin archivos, como el duelo) ----------
    const sonido = (() => {
        let ctx = null, salida = null;
        let activo = localStorage.getItem('toroHaxRuletaSonido') !== '0';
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
        function volumen(t0, dur, vol) {
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            g.connect(salida);
            return g;
        }
        function tono(t0, hz, dur, tipo, vol, hasta) {
            const o = ctx.createOscillator();
            o.type = tipo;
            o.frequency.setValueAtTime(hz, t0);
            if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
            o.connect(volumen(t0, dur, vol));
            o.start(t0);
            o.stop(t0 + dur + 0.05);
        }
        function ruido(t0, dur, tipo, desde, hasta, vol) {
            const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), x = b.getChannelData(0);
            for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
            const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
            s.buffer = b;
            f.type = tipo;
            f.frequency.setValueAtTime(desde, t0);
            f.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
            s.connect(f).connect(volumen(t0, dur, vol));
            s.start(t0);
        }
        const metal = (t, vol) => { ruido(t, 0.03, 'highpass', 2600, 2600, vol); tono(t, 1900, 0.03, 'square', vol * 0.3); };
        const con = fn => () => { if (audio()) fn(ctx.currentTime); };
        const notas = (hz, paso, dur, vol) => con(t => hz.forEach((h, i) => tono(t + i * paso, h, dur, 'triangle', vol)));
        return {
            get activo() { return activo; },
            alternar() { activo = !activo; localStorage.setItem('toroHaxRuletaSonido', activo ? '1' : '0'); audio(); },
            despertar: audio,
            disparo: con(t => { ruido(t, 0.09, 'highpass', 1200, 900, 0.8); ruido(t, 0.65, 'lowpass', 5200, 160, 1); tono(t, 170, 0.32, 'sine', 0.9, 38); }),
            sinBala: con(t => { metal(t, 0.5); metal(t + 0.07, 0.25); }),
            recarga: con(t => { for (let i = 0; i < 9; i++) metal(t + i * 0.055 + i * i * 0.004, 0.2); metal(t + 0.95, 0.5); }),
            herida: notas([330, 220], 0.12, 0.3, 0.3),
            miTurno: notas([784, 1047], 0.12, 0.3, 0.35),
            victoria: notas([523, 659, 784, 1047, 1319], 0.13, 0.5, 0.35),
            derrota: notas([392, 370, 330, 262], 0.22, 0.5, 0.35),
            tic: con(t => tono(t, 1200, 0.05, 'square', 0.12))
        };
    })();

    // ---------- Servidor ----------
    async function pedir(ruta, cuerpo) {
        const r = await fetch(API + ruta, cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.assign({ numericId: Number(ID), token: TOKEN, id: DUELO }, cuerpo)) } : undefined);
        const d = await r.json().catch(() => ({ success: false, message: 'El servidor no respondió bien. Inténtalo de nuevo.' }));
        if (d.code === 'session') {
            localStorage.clear();
            sessionStorage.setItem('toroHaxVolver', 'ruleta.html' + location.search);
            window.location.href = 'login.html';
            throw new Error('sesión');
        }
        return d;
    }
    const credencial = `numericId=${encodeURIComponent(ID)}&token=${encodeURIComponent(TOKEN)}`;
    const error = msg => ThUI.alert(limpiar(msg) || 'No se pudo.', { title: 'Ruleta Toro', tone: 'error' });

    // Espera larga: el servidor responde cuando cambia lo que ves o a los 25 s
    async function seguir() {
        for (;;) {
            const t0 = Date.now();
            let r;
            try { r = await pedir(`/api/ruleta-toro/estado?id=${encodeURIComponent(DUELO)}&${credencial}&espera=1&conocido=${encodeURIComponent(est.clave)}`); } catch (e) {
                if (e.message === 'sesión') return;
                await pausa(4000);
                continue;
            }
            if (!r.success) {
                if (['no_existe', 'no_es_parte', 'en_discord'].includes(r.code)) { if (!(est.d && est.d.final)) sinDuelo(r.message); return; }
                await pausa(5000);
                continue;
            }
            // El reloj del servidor: solo de una respuesta rápida (una que esperó trae la hora de cuando empezó)
            if (Date.now() - t0 < 1500) est.desfase = r.ahora - Date.now();
            const cambio = r.clave !== est.clave;
            await aplicar(r);
            if (est.d && est.d.final) return; // terminado: ya no cambia
            if (!cambio) await pausa(300);
        }
    }
    async function accion(cuerpo) {
        if (est.enviando) return false;
        est.enviando = true;
        pintar();
        try {
            const r = await pedir('/api/ruleta-toro/accion', cuerpo);
            if (!r.success) { error(r.message); return false; }
            est.enviando = false; // la jugada se anima desde aquí
            await aplicar(r);
            return true;
        } catch (e) {
            if (e.message !== 'sesión') error('Sin conexión con el servidor. Inténtalo de nuevo.');
            return false;
        } finally {
            est.enviando = false;
            pintar();
        }
    }

    // Muestra lo recibido: primero cada jugada nueva, una por una, y después el estado. Lo que llega mientras tanto queda en est.ultima
    async function aplicar(r) {
        est.clave = r.clave;
        const nuevo = r.duelo, visto = est.ultima;
        if (visto && visto.juego && (!nuevo.juego || nuevo.juego.turnoN < visto.juego.turnoN)) return; // una respuesta vieja que llegó tarde
        est.ultima = nuevo;
        if (est.animando) return;
        while (est.ultima !== est.d) {
            const d = est.ultima, antes = est.d;
            if (!antes) est.vista = d.jugadas.reduce((m, j) => Math.max(m, j.n), 0); // al cargar la página no se repite lo anterior
            else if (d.jugadas.some(j => j.n > est.vista)) {
                est.animando = true;
                try {
                    for (const j of d.jugadas) if (j.n > est.vista) { est.vista = j.n; await animar(j, d); }
                } catch (e) { console.error(e); } finally { est.animando = false; }
            }
            est.d = d;
            if (antes && d.juego && !d.final) {
                if (!antes.juego || antes.juego.ronda !== d.juego.ronda) sonido.recarga();
                if (antes.piedad === d.yo && d.piedad < 0 && d.estado === 'jugando') ThUI.alert(`${d.lados[1 - d.yo].nombre} no tuvo piedad: el duelo sigue.`, { title: 'Ruleta Toro' });
                if (d.juego.turno === d.yo && (!antes.juego || antes.juego.turnoN !== d.juego.turnoN)) setTimeout(sonido.miTurno, antes.juego && antes.juego.ronda === d.juego.ronda ? 0 : 1100);
            }
            pintar();
        }
    }

    function sinDuelo(msg) {
        ['#rlCargando', '#rlCab', '#vApuesta', '#vJuego'].forEach(s => { $(s).hidden = true; });
        $('#vEspera').hidden = false;
        $('#vEspera').querySelectorAll('[data-accion]').forEach(b => { b.hidden = true; });
        $('#esperaTitulo').textContent = 'Ruleta Toro';
        $('#esperaTexto').textContent = `${limpiar(msg)} Para jugar una, reta a alguien desde Juegos o usa /tororuleta en el Discord de ToroHax.`;
    }

    // ---------- Vistas ----------
    function pintar() {
        const d = est.d;
        if (!d || est.animando) return;
        const fase = d.juego ? 'juego' : ['apuestas', 'iniciando'].includes(d.estado) ? 'apuesta' : 'espera';
        $('#rlCargando').hidden = true;
        $('#rlCab').hidden = false;
        $('#rlVs').replaceChildren(d.lados[0].nombre, crear('span', null, 'VS'), d.lados[1].nombre);
        $('#vEspera').hidden = fase !== 'espera';
        $('#vApuesta').hidden = fase !== 'apuesta';
        const empieza = fase === 'juego' && $('#vJuego').hidden;
        $('#vJuego').hidden = fase !== 'juego';
        if (fase === 'juego') {
            pintarJuego();
            if (empieza) $('.rl-mesa').scrollIntoView({ block: 'center' }); // después de pintar: medir antes haría girar la pistola al entrar
        }
        else if (fase === 'apuesta') pintarApuesta();
        else pintarEspera();
        document.title = `${d.estado === 'jugando' && d.juego.turno === d.yo ? '¡Tu turno! - ' : ''}Ruleta Toro - ToroHax`;
        tictac();
        if (d.final && d.juego && !est.finMostrado) mostrarFinal();
    }

    function pintarEspera() {
        const d = est.d, reto = d.estado === 'reto';
        const REGLAS = 'Un tambor de 6 espacios con 1 a 4 balas y 3 vidas cada uno. En tu turno te disparas (sin bala, sigues tú) o le disparas a tu rival. Tienes 35 segundos por turno o pierdes una vida. Quien gana se lleva lo que apostó el otro.';
        $('#esperaTitulo').textContent = d.final ? 'Fin del duelo' : 'Ruleta Toro';
        $('#esperaTexto').textContent = d.final ? limpiar(d.final.texto) : d.yo === 1 ? `${d.lados[0].nombre} te reta a la Ruleta Toro. ${REGLAS}`
            : `Esperando que ${d.lados[1].nombre} acepte. Le avisamos por Discord; también puede aceptar desde Juegos. ${REGLAS}`;
        const ver = { aceptar_reto: d.yo === 1, rechazar: d.yo === 1, cancelar_reto: d.yo === 0 };
        $('#vEspera').querySelectorAll('[data-accion]').forEach(b => { b.hidden = !reto || !ver[b.dataset.accion]; b.disabled = est.enviando; });
    }

    // ---------- Apuestas ----------
    // La figurita dibujada; si el álbum no cargó, su ID
    function figurita(key) {
        const [cardId, rareza] = key.split(':');
        return est.cartasListas ? window.ToroCartas.carta(cardId, rareza) : crear('span', 'texto', key);
    }
    const nombreCarta = key => (est.cartasListas ? window.ToroCartas.nombre(key.split(':')[0]) : key);
    const guardada = () => { const l = est.d.lados[est.d.yo]; return { cartas: l.cartas, torocoins: l.torocoins }; };
    const sinGuardar = () => { const g = guardada(); return est.mia.torocoins !== g.torocoins || est.mia.cartas.join() !== g.cartas.join(); };

    async function cargarAlbum() {
        try {
            const r = await pedir(`/api/album/estado?${credencial}`);
            if (!r.success) throw new Error(r.message);
            // La pegada en el álbum no se apuesta
            est.album = { torocoins: r.torocoins, cartas: r.figuritas.map(f => ({ key: f.key, cardId: f.cardId, n: f.cantidad - (r.pegadas[f.cardId] === f.key ? 1 : 0) })).filter(f => f.n > 0) };
        } catch (e) {
            if (e.message === 'sesión') return;
            est.album = { torocoins: null, cartas: [], error: true };
        }
        if (est.d) pintar();
    }

    function pintarApuesta() {
        const d = est.d;
        if (!est.mia) { est.mia = { cartas: [...guardada().cartas], torocoins: guardada().torocoins }; $('#monedas').value = est.mia.torocoins || ''; cargarAlbum(); }
        const cerrado = d.estado !== 'apuestas' || est.enviando, pendiente = sinGuardar(), mio = d.lados[d.yo], rival = d.lados[1 - d.yo];
        $('#apuestaTexto').textContent = d.estado === 'iniciando' ? 'Guardando las apuestas…'
            : `Cada uno apuesta hasta ${d.maxCartas} figuritas y las ToroCoins que quiera. Guarda la tuya y acepten los dos: si alguien la cambia, hay que volver a aceptar. Quien gane se lleva todo.`;
        const lado = (el, titulo, ap, l, quitar) => {
            const monedas = crear('div', 'monedas', `${fmt(ap.torocoins)} ToroCoins`), cartas = crear('div', 'rl-cartas');
            monedas.prepend(icono('fa-solid fa-coins'));
            cartas.append(...ap.cartas.map((key, i) => {
                const b = crear(quitar ? 'button' : 'div', 'rl-carta');
                b.append(figurita(key));
                if (quitar) {
                    b.type = 'button';
                    b.disabled = cerrado;
                    b.setAttribute('aria-label', `Quitar ${nombreCarta(key)} de tu apuesta`);
                    b.append(crear('span', 'n quitar', '×'));
                    b.addEventListener('click', () => { est.mia.cartas.splice(i, 1); pintar(); });
                }
                return b;
            }));
            if (!ap.cartas.length) cartas.append(crear('div', 'rl-vacio', 'Sin figuritas'));
            el.className = `rl-lado${l.acepto ? ' listo' : ''}`;
            el.replaceChildren(crear('h3', null, titulo), monedas, cartas, crear('div', 'estado', quitar && pendiente ? 'Tienes cambios sin guardar.' : l.acepto ? 'Aceptó las apuestas.' : 'Todavía no acepta.'));
        };
        lado($('#apuestaYo'), 'Tu apuesta', est.mia, mio, true);
        lado($('#apuestaRival'), `Apuesta de ${rival.nombre}`, rival, rival, false);
        $('#saldo').textContent = est.album && est.album.torocoins != null ? `(tienes ${fmt(est.album.torocoins)})` : '';
        pintarMisCartas(cerrado);
        $('#monedas').disabled = cerrado;
        $('#btnGuardar').disabled = cerrado || !pendiente;
        $('#btnAceptar').disabled = cerrado || pendiente || mio.acepto || !d.lados.some(l => l.torocoins || l.cartas.length);
        $('#btnCancelar').disabled = cerrado;
    }
    function pintarMisCartas(cerrado) {
        const caja = $('#misCartas'), q = norm($('#buscar').value).replace(/^#/, '').trim();
        if (!est.album) return caja.replaceChildren(crear('div', 'rl-vacio', 'Cargando tus figuritas…'));
        const lista = est.album.cartas.filter(f => !q || norm(nombreCarta(f.key)).includes(q) || norm(f.cardId) === q);
        const lleno = est.mia.cartas.length >= est.d.maxCartas;
        // Dibujar las cartas cuesta: se rehacen solo si cambia la lista
        const firma = `${q}|${lista.length}|${est.cartasListas}`;
        if (caja.dataset.firma !== firma) {
            caja.dataset.firma = firma;
            // shortcut: se muestran 60; con más, el buscador encuentra el resto. Paginar si alguien lo pide
            caja.replaceChildren(...lista.slice(0, 60).map(f => {
                const b = crear('button', 'rl-carta');
                b.type = 'button';
                b.dataset.key = f.key;
                b.append(figurita(f.key), crear('span', 'n'));
                b.addEventListener('click', () => { est.mia.cartas.push(f.key); pintar(); });
                return b;
            }));
            if (lista.length > 60) caja.append(crear('div', 'rl-vacio', `Hay ${lista.length - 60} más: búscalas por nick o ID.`));
            if (!lista.length) caja.append(crear('div', 'rl-vacio', est.album.error ? 'No se pudieron cargar tus figuritas. Recarga la página.' : q ? 'Ninguna figurita coincide.' : 'No tienes figuritas repetidas para apostar (las pegadas no cuentan).'));
        }
        caja.querySelectorAll('[data-key]').forEach(b => {
            const quedan = est.album.cartas.find(f => f.key === b.dataset.key).n - est.mia.cartas.filter(k => k === b.dataset.key).length;
            b.querySelector('.n').textContent = `×${quedan}`;
            b.disabled = cerrado || lleno || quedan <= 0;
            b.setAttribute('aria-label', `Apostar ${nombreCarta(b.dataset.key)}, ${plural(quedan, 'copia', 'copias')}`);
        });
    }

    // ---------- La mesa ----------
    const COLORES = ['#5dc8e8', '#2df2c1', '#f1c40f', '#e67e22', '#9b59b6', '#1abc9c'];
    function pintarJugador(el, l, turno, vidas, maxVidas) {
        // La foto se deja si no cambió, para que no parpadee
        const firma = `${l.nombre}|${l.avatar}`;
        if (el.dataset.firma !== firma) {
            el.dataset.firma = firma;
            const conFoto = /^https:\/\/(cdn|media)\.discordapp\.(com|net)\//.test(l.avatar || '');
            const foto = crear(conFoto ? 'img' : 'div', 'rl-foto', conFoto ? null : [...l.nombre][0] || '?');
            if (conFoto) { foto.src = l.avatar; foto.alt = ''; } else foto.style.background = COLORES[l.numericId % COLORES.length];
            el.replaceChildren(foto, crear('div', 'nom', l.nombre), crear('div', 'rl-vidas'));
        }
        el.classList.toggle('turno', turno);
        el.classList.toggle('fuera', vidas <= 0);
        const caja = el.querySelector('.rl-vidas');
        caja.setAttribute('role', 'img');
        caja.setAttribute('aria-label', plural(vidas, 'vida', 'vidas'));
        caja.replaceChildren(...Array.from({ length: maxVidas }, (_, i) => icono(`fa-solid fa-heart${i < vidas ? '' : ' no'}`)));
    }
    function pintarMesa(d, turno, vidas) {
        [[$('#jugYo'), d.yo], [$('#jugRival'), 1 - d.yo]].forEach(([el, i]) => pintarJugador(el, d.lados[i], turno === i, vidas[i], d.maxVidas));
    }
    // Cuántas balas y espacios vacíos quedan, no en qué orden: una barra se apaga con cada disparo, según lo que salió
    function pintarTambor(ronda, espacios, cargadas, balas, vacios) {
        $('#rondaTitulo').textContent = `Ronda ${ronda}`;
        const lista = $('#balas');
        if (lista.children.length !== espacios) lista.replaceChildren(...Array.from({ length: espacios }, () => crear('li')));
        [...lista.children].forEach((li, i) => {
            const esBala = i < cargadas;
            li.className = `${esBala ? 'bala' : ''}${(esBala ? i >= balas : i - cargadas >= vacios) ? ' gastada' : ''}`;
        });
        $('#balasTexto').textContent = `${balas === 1 ? 'Queda' : 'Quedan'} ${plural(balas, 'bala', 'balas')} en ${plural(balas + vacios, 'espacio', 'espacios')}.`;
    }
    const vaciosDe = g => g.espacios - g.disparos - g.balas;
    function decir(texto, detalle, clase) {
        const a = $('#aviso');
        a.className = `rl-aviso${clase ? ` ${clase}` : ''}`;
        a.replaceChildren(texto, crear('small', null, detalle || ''));
    }
    // La pistola: al lado de quien la tiene (o acercándose a quien apunta) y mirando a "hacia"
    function moverPistola(cerca, hacia, encima) {
        const izq = i => i === est.ultima.yo, p = $('#pistola');
        p.style.left = izq(cerca) ? (encima ? '33%' : '37%') : (encima ? '67%' : '63%');
        p.classList.toggle('a-der', !izq(hacia));
    }
    function claseUnaVez(el, clase, ms) {
        el.classList.remove(clase);
        void el.offsetWidth;
        el.classList.add(clase);
        setTimeout(() => el.classList.remove(clase), ms);
    }

    function pintarJuego() {
        const d = est.d, g = d.juego, miTurno = d.estado === 'jugando' && g.turno === d.yo, rival = d.lados[1 - d.yo];
        pintarMesa(d, d.estado === 'jugando' ? g.turno : -1, d.lados.map(l => l.vidas));
        pintarTambor(g.ronda, g.espacios, g.cargadas, g.balas, vaciosDe(g));
        moverPistola(g.turno, 1 - g.turno);
        if (d.final) decir('Fin del duelo', limpiar(d.final.texto));
        else if (d.estado === 'repartiendo') decir('Repartiendo lo apostado…');
        else decir(miTurno ? '¡Tu turno!' : `Turno de ${rival.nombre}`, miTurno ? 'Dispárate o dispárale. Si te disparas y no hay bala, sigues tú.' : 'Espera su disparo.');
        document.querySelectorAll('[data-tiro]').forEach(b => { b.disabled = !miTurno || est.enviando; });
        const jugando = d.estado === 'jugando';
        $('#btnPiedad').disabled = !jugando || d.piedad >= 0 || est.enviando;
        $('#btnPiedad').lastChild.textContent = jugando && d.piedad === d.yo ? ' Piedad pedida' : ' Pedir piedad';
        $('#piedad').hidden = !jugando || d.piedad !== 1 - d.yo;
        $('#piedadTexto').textContent = `${rival.nombre} pide piedad. Si la aceptas, cada uno recupera lo que apostó.`;
        $('#piedad').querySelectorAll('button').forEach(b => { b.disabled = est.enviando; });
    }

    // Una jugada: la pistola gira y se acerca a quien apunta, y dispara o suena vacía
    async function animar(j, d) {
        const nom = i => d.lados[i].nombre, yo = d.yo, corto = sinMovimiento.matches;
        const g = est.d.juego, previas = est.d.lados.map(l => l.vidas);
        const herido = $(j.a === yo ? '#jugYo' : '#jugRival');
        document.querySelectorAll('[data-tiro]').forEach(b => { b.disabled = true; });
        $('#piedad').hidden = true;
        if (j.tipo === 'vencido') {
            decir(`${j.a === yo ? 'No disparaste' : `${nom(j.a)} no disparó`} a tiempo`, 'Pierde una vida.', 'bang');
            pintarMesa(d, -1, j.vidas);
            claseUnaVez(herido, 'herido', 600);
            sonido.herida();
            await pausa(1300);
        } else {
            const si = j.de === j.a;
            pintarMesa(d, j.de, previas);
            decir(j.de === yo ? (si ? 'Te apuntas…' : `Le apuntas a ${nom(j.a)}…`) : si ? `${nom(j.de)} se apunta…` : `${nom(j.de)} te apunta…`);
            moverPistola(j.a, j.a, true);
            await pausa(corto ? 500 : 950);
            // Lo que queda del tambor después de este disparo (una ronda nueva se ve al final)
            if (g && g.ronda) {
                g.balas = Math.max(0, g.balas - (j.bala ? 1 : 0));
                g.disparos += 1;
                pintarTambor(g.ronda, g.espacios, g.cargadas, g.balas, Math.max(0, vaciosDe(g)));
            }
            if (j.bala) {
                sonido.disparo();
                claseUnaVez($('#pistola'), 'dispara', 420);
                claseUnaVez(herido, 'herido', 600);
                pintarMesa(d, -1, j.vidas);
                decir('¡BANG!', j.a === yo ? 'Pierdes una vida.' : `${nom(j.a)} pierde una vida.`, 'bang');
                await pausa(1500);
            } else {
                sonido.sinBala();
                claseUnaVez($('#pistola'), 'clic', 240);
                decir('Clic… sin bala', si ? (j.de === yo ? 'Sigues tú.' : `Sigue ${nom(j.de)}.`) : 'El turno pasa.');
                await pausa(1000);
            }
        }
        est.d.lados.forEach((l, i) => { l.vidas = j.vidas[i]; }); // si viene otra jugada, parte de aquí
    }

    function mostrarFinal() {
        const d = est.d, gane = d.final.ganador === d.yo, perdi = d.final.ganador === 1 - d.yo, t = $('#finalTitulo');
        est.finMostrado = true;
        t.textContent = gane ? '¡GANASTE!' : perdi ? 'PERDISTE' : d.estado === 'piedad' ? 'PIEDAD' : 'FIN DEL DUELO';
        t.className = `titulo${gane ? ' gana' : perdi ? ' pierde' : ''}`;
        $('#finalTexto').textContent = limpiar(d.final.texto);
        $('#capaFinal').hidden = false;
        $('#btnCerrarFinal').focus();
        if (gane) sonido.victoria(); else if (perdi) sonido.derrota();
    }

    // ---------- Reloj ----------
    function tictac() {
        const d = est.d, r = $('#reloj');
        const hasta = !d || d.final ? 0 : d.estado === 'jugando' ? d.juego.turnoHasta : d.expiraEn;
        r.hidden = !hasta;
        if (!hasta) return;
        const seg = Math.max(0, Math.ceil((hasta - (Date.now() + est.desfase)) / 1000));
        r.textContent = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
        r.classList.toggle('poco', seg <= 10);
        // Los últimos 10 s de tu turno, un tic por segundo
        if (d.estado === 'jugando' && d.juego.turno === d.yo && !est.animando && seg <= 10 && seg > 0 && seg !== est.ticUltimo) { est.ticUltimo = seg; sonido.tic(); }
    }
    setInterval(tictac, 250);

    // ---------- Botones ----------
    function pintarSonido() {
        $('#btnSonido').setAttribute('aria-pressed', String(sonido.activo));
        $('#btnSonido').replaceChildren(icono(`fa-solid ${sonido.activo ? 'fa-volume-high' : 'fa-volume-xmark'}`));
    }
    pintarSonido();
    $('#btnSonido').addEventListener('click', () => { sonido.alternar(); pintarSonido(); });
    ['click', 'keydown'].forEach(e => document.addEventListener(e, () => sonido.despertar(), { passive: true }));
    document.querySelectorAll('[data-accion]').forEach(b => b.addEventListener('click', () => accion({ accion: b.dataset.accion })));
    document.querySelectorAll('[data-tiro]').forEach(b => b.addEventListener('click', () => accion({ accion: b.dataset.tiro, n: est.d.juego.turnoN })));
    $('#monedas').addEventListener('input', e => { est.mia.torocoins = Math.max(0, Math.floor(Number(e.target.value) || 0)); pintar(); });
    $('#buscar').addEventListener('input', () => pintar());
    $('#btnGuardar').addEventListener('click', () => accion({ accion: 'apuesta', cartas: est.mia.cartas, torocoins: est.mia.torocoins }));
    $('#btnAceptar').addEventListener('click', () => accion({ accion: 'aceptar', n: est.d.version }));
    $('#btnCancelar').addEventListener('click', async () => {
        if (await ThUI.confirm('¿Cancelar el duelo? Todavía no se ha descontado nada.', { title: 'Ruleta Toro', okText: 'Cancelar duelo', cancelText: 'Seguir', danger: true })) accion({ accion: 'cancelar' });
    });
    $('#btnPiedad').addEventListener('click', async () => {
        if (await ThUI.confirm('¿Pedir piedad? Si tu rival la acepta, el duelo termina y cada uno recupera lo que apostó. Tu turno sigue corriendo.', { title: 'Ruleta Toro', okText: 'Pedir piedad', cancelText: 'Seguir jugando' })) accion({ accion: 'piedad' });
    });
    const cerrarFinal = () => { $('#capaFinal').hidden = true; };
    $('#btnCerrarFinal').addEventListener('click', cerrarFinal);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarFinal(); });

    if (!/^[0-9a-f]{16}$/.test(DUELO)) return sinDuelo('Falta el duelo en el enlace.');
    // Las figuritas se cargan aparte: si el álbum falla, la partida sigue y se ven por su ID
    if (window.ToroCartas) window.ToroCartas.preparar().then(() => { est.cartasListas = true; pintar(); }).catch(e => console.error(e));
    seguir();
})();

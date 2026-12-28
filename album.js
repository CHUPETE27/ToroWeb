// Álbum de figuritas (album.html). Las reglas, el azar y los precios viven en bot.js (bloque ÁLBUM): aquí solo se muestra.
(() => {
    'use strict';
    const API = 'https://torobot-izu5.onrender.com';
    const ID = localStorage.getItem('toroHaxLoggedId');
    const TOKEN = localStorage.getItem('toroHaxToken');
    const NS = 'http://www.w3.org/2000/svg';
    const POR_PAGINA = 9;
    const FALLBACK = 'album/especiales/logo-torohax.webp';
    // Círculo de la carta (circle40 de la plantilla, en coordenadas del viewBox): deja ver un anillo del color de la rareza
    const CENTRO = { cx: 60.384, cy: 71.247, r: 29.8 };
    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const anchoDoble = window.matchMedia('(min-width: 861px)');

    const $ = (sel, el = document) => el.querySelector(sel);
    const crear = (tag, clase, texto) => {
        const e = document.createElement(tag);
        if (clase) e.className = clase;
        if (texto != null) e.textContent = texto;
        return e;
    };
    const fmt = n => Number(n || 0).toLocaleString('es-CL');
    const esperar = ms => new Promise(r => setTimeout(r, ms));
    const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

    const est = {
        cat: null, rarezas: {}, rango: {}, porId: new Map(), orden: new Map(), videos: {}, fotos: {},
        premios: [], vitrina: [], especiales: [], jugadores: [], toromundial: [], cromaticas: [], stickers: [], audios: [], inicio: {},
        estado: null, tienda: null, desfase: 0, vista: 'album', pagina: 0, paginas: [], paginaDe: new Map(),
        filtro: 'pegar', mostrar: 48, cant: 1, girando: false, abriendo: false, tpl: null
    };
    // Mapa (m): mitad 'i' izquierda y 'd' derecha, o 'a' arriba y 'b' abajo (en el álbum van juntas); una sola carta 'h' acostada o
    // 'v' parada; o un cuarto de un mapa en 2×2 ('ai', 'ad', 'bi', 'bd'). Cromática: jugada de
    // ToroMatch en video, id C<número>. Premio: carta de un premio de un jugador, id A<número> (n = nick, s = premio); la del Torero
    // lleva video (v) en vez de su foto. Trofeo de un premio: AP<número>, una carta parada con la foto entera (m = 'v'), pegada a sus
    // ganadores. ToroMundial: M<número>, p = su lugar en la página. Sticker del Discord: CS<número>, st = imagen. Audio del soundboard:
    // CA<número>, snd = sound_id, emi/em = emoji. Vitrina: trofeo de la Selección, V<número>, una sola carta (m = 'h' o 'v') con la foto
    // del mensaje de Discord (est.fotos) y su texto. Animada: especial cromática con imagen (el logo en movimiento)
    const CUARTOS = ['ai', 'ad', 'bi', 'bd'];
    const esMapa = c => !!c.e && ['i', 'd', 'a', 'b', 'h', 'v', ...CUARTOS].includes(c.m);
    const esCromatica = c => /^C\d+$/.test(c.id);
    const esPremio = c => /^AP?\d+$/.test(c.id);
    const esTrofeo = c => /^AP\d+$/.test(c.id);
    const esToroMundial = c => /^M\d+$/.test(c.id);
    const esSticker = c => /^CS\d+$/.test(c.id);
    const esAudio = c => /^CA\d+$/.test(c.id);
    const esVitrina = c => /^V\d+$/.test(c.id);
    const esAnimada = c => /^E\d+$/.test(c.id) && c.r === 'cromatica' && !!c.img;
    const conVideo = c => !!c.v || esCromatica(c);
    const MAPAS_POR_PAGINA = 3;
    // Ancho de un mapa de una sola carta en su fila, en cartas: la acostada mide lo mismo de alto que una parada (.mapa-sueltas)
    const ANCHO_SUELTA = { h: 1.7133, v: 1 };

    // ---------- Servidor ----------
    async function pedir(ruta, cuerpo) {
        const opciones = cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ numericId: Number(ID), token: TOKEN }, cuerpo)) } : undefined;
        const r = await fetch(API + ruta, opciones);
        const d = await r.json().catch(() => ({ success: false, message: 'El servidor no respondió bien. Inténtalo de nuevo.' }));
        if (d.code === 'session') {
            localStorage.clear();
            window.location.href = 'login.html';
            throw new Error('sesión');
        }
        return d;
    }
    const pedirSeguro = (ruta, cuerpo) => pedir(ruta, cuerpo).catch(e => ({ success: false, message: e.message === 'sesión' ? '' : 'Sin conexión con el servidor. Inténtalo de nuevo.' }));
    const rutaEstado = () => `/api/album/estado?numericId=${encodeURIComponent(ID)}&token=${encodeURIComponent(TOKEN)}`;

    // El catálogo puede ser grande: se guarda y solo se vuelve a bajar si cambió la versión
    async function cargarCatalogo() {
        let cache = null;
        try { cache = JSON.parse(localStorage.getItem('toroHaxAlbumCat') || 'null'); } catch (e) { cache = null; }
        try {
            const d = await fetch(`${API}/api/album/catalogo${cache && cache.version ? `?v=${encodeURIComponent(cache.version)}` : ''}`).then(r => r.json());
            if (d.sinCambios && cache) return cache;
            if (!d.success) throw new Error(d.message || 'El álbum no está disponible ahora.');
            try { localStorage.setItem('toroHaxAlbumCat', JSON.stringify(d)); } catch (e) { /* sin espacio: se baja de nuevo la próxima vez */ }
            return d;
        } catch (e) {
            if (cache && cache.cartas) return cache;
            throw e;
        }
    }

    function ponerTienda(t) {
        est.tienda = t && t.success ? t : null;
        if (est.tienda) est.desfase = t.ahora - Date.now();
    }

    // ---------- Plantillas de las cartas ----------
    // Sus <defs> y el marco (la capa de Inkscape) van una sola vez a #albDefs. El marco se parte en dos en rect40 (el degradado
    // que oscurece la parte baja del disco): cada carta es <use fondo> + centro + <use frente> + textos, así el avatar queda
    // bajo el degradado, el texto fijo TOROHAX y la textura, como en el diseño.
    async function cargarPlantillas() {
        const [base, leg] = await Promise.all(['album/carta-base.svg', 'album/carta-legendaria.svg'].map(u =>
            fetch(u).then(r => { if (!r.ok) throw new Error(`No se pudo cargar ${u}`); return r.text(); })));
        const sprite = $('#albDefs');
        const defs = document.createElementNS(NS, 'defs');
        sprite.appendChild(defs);
        const preparar = (texto, prefijo) => {
            const raiz = new DOMParser().parseFromString(texto, 'image/svg+xml').documentElement;
            raiz.querySelectorAll('defs').forEach(d => { [...d.childNodes].forEach(n => defs.appendChild(document.importNode(n, true))); d.remove(); });
            const marco = raiz.querySelector(`#${prefijo}-layer1`);
            const corte = marco && marco.querySelector(`#${prefijo}-rect40`);
            if (!corte || !raiz.querySelector('[data-c=centro]')) throw new Error('La plantilla de la carta cambió (falta rect40 o el centro).');
            const partes = { fondo: [], frente: [] };
            let parte = 'fondo';
            [...marco.children].forEach(n => { if (n === corte) parte = 'frente'; partes[parte].push(n); });
            for (const nombre of ['fondo', 'frente']) {
                const g = document.createElementNS(NS, 'g');
                g.id = `${prefijo}-${nombre}`;
                g.setAttribute('transform', marco.getAttribute('transform'));
                partes[nombre].forEach(n => g.appendChild(document.importNode(n, true)));
                defs.appendChild(g);
            }
            marco.remove();
            const tpl = document.importNode(raiz, true);
            tpl.removeAttribute('id');
            const usar = nombre => {
                const u = document.createElementNS(NS, 'use');
                u.setAttribute('href', `#${prefijo}-${nombre}`);
                u.setAttribute('data-c', 'marco');
                return u;
            };
            const centroTpl = tpl.querySelector('[data-c=centro]');
            tpl.insertBefore(usar('fondo'), tpl.firstChild);
            centroTpl.after(usar('frente'));
            return tpl;
        };
        est.tpl = { b: preparar(base, 'b'), l: preparar(leg, 'l') };
        for (const r of est.cat.rarezas) {
            if (!r.tono) continue;
            const f = document.createElementNS(NS, 'filter');
            f.id = `alb-tono-${r.id}`;
            f.setAttribute('color-interpolation-filters', 'sRGB');
            const m = document.createElementNS(NS, 'feColorMatrix');
            m.setAttribute('type', 'hueRotate');
            m.setAttribute('values', String(r.tono));
            f.appendChild(m);
            defs.appendChild(f);
        }
        const clip = document.createElementNS(NS, 'clipPath');
        clip.id = 'alb-centro';
        const circ = document.createElementNS(NS, 'circle');
        circ.setAttribute('cx', CENTRO.cx); circ.setAttribute('cy', CENTRO.cy); circ.setAttribute('r', CENTRO.r);
        clip.appendChild(circ);
        defs.appendChild(clip);
        // Centro de una cromática mientras su video no carga
        const arco = document.createElementNS(NS, 'linearGradient');
        arco.id = 'alb-croma';
        arco.setAttribute('x1', '0'); arco.setAttribute('y1', '0'); arco.setAttribute('x2', '1'); arco.setAttribute('y2', '1');
        ['#ff5f6d', '#ffc371', '#47e891', '#3ac6ff', '#a56bff', '#ff6ad5'].forEach((c, i, l) => {
            const s = document.createElementNS(NS, 'stop');
            s.setAttribute('offset', String(i / (l.length - 1)));
            s.setAttribute('stop-color', c);
            arco.appendChild(s);
        });
        defs.appendChild(arco);
    }

    // ---------- Cartas ----------
    const nombreRz = id => (est.rarezas[id] && est.rarezas[id].nombre) || id;
    const colorRz = id => (est.rarezas[id] && est.rarezas[id].color) || '#888';
    const etiquetaCarta = c => (c.e ? c.id : `#${c.id}`);

    // Una figurita que ya no está en el catálogo (jugador sin Discord, especial retirada, jugada borrada, premio perdido, sticker
    // o audio borrado): se muestra con lo que guardó
    const cartaFantasma = f => {
        const tipo = (/^(CS|CA|AP|[ECAMV])(?=\d)/.exec(f.cardId) || [])[1] || '';
        return { id: f.cardId, e: tipo ? 1 : 0, n: { E: 'ESPECIAL', C: 'CROMÁTICA', A: 'PREMIO', AP: 'TROFEO', M: 'TOROMUNDIAL', V: 'VITRINA', CS: 'STICKER', CA: 'AUDIO' }[tipo] || `#${f.cardId}`, s: f.rolOrigen || '', r: f.rareza, fantasma: true };
    };
    const cartaDe = f => est.porId.get(f.cardId) || cartaFantasma(f);

    function partir(t) {
        const medio = t.length / 2;
        let mejor = -1;
        for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (mejor < 0 || Math.abs(i - medio) < Math.abs(mejor - medio))) mejor = i;
        return mejor < 0 ? [t, ''] : [t.slice(0, mejor), t.slice(mejor + 1)];
    }
    // NOMBRE_1 y NOMBRE_2: nick y rol (un nick largo con espacios ocupa las dos líneas); especiales: título y subtítulo.
    // El tercero dice si la segunda línea es el rol o el subtítulo (va más chica, en Anton)
    function lineasCarta(c, rolOrigen) {
        if (c.e) return [c.n || '', c.s || '', true];
        const nick = c.n || `#${c.id}`;
        if ([...nick].length > 14 && nick.includes(' ')) return [...partir(nick), false];
        return [nick, rolOrigen || c.s || '', true];
    }
    function ponerTexto(t, texto, base) {
        t.textContent = texto;
        const n = [...texto].length;
        t.setAttribute('font-size', n > 12 ? Math.max(8, base * 12 / n).toFixed(1) : String(base));
    }
    // Rol o subtítulo bajo el nick: en Anton y más chico, para que no compita con el nick ni se salga del marco
    function ponerSubtitulo(t, texto) {
        t.textContent = texto;
        const n = [...texto].length;
        t.setAttribute('font-family', 'Anton,Oswald,sans-serif');
        t.setAttribute('font-size', n > 16 ? Math.max(6, 9 * 16 / n).toFixed(1) : '9');
        t.setAttribute('letter-spacing', '.5');
        t.setAttribute('y', '123.4');
        t.setAttribute('fill-opacity', '.85');
    }
    // Camiseta de una especial (k: lo mismo que /colors de HaxBall); se dibuja con svgAvatarHaxball de diseñador_bola.js
    const HEX = /^[0-9A-Fa-f]{6}$/;
    const kitDe = c => {
        const k = c.e && c.k;
        return k && Number.isFinite(k.angulo) && HEX.test(k.texto) && Array.isArray(k.colores) && k.colores.length >= 1 && k.colores.length <= 3
            && k.colores.every(x => HEX.test(x)) && typeof svgAvatarHaxball === 'function' ? k : null;
    };
    function imagenCentro(c) {
        if (esVitrina(c) && URL_DISCORD.test(est.fotos[c.id] || '')) return { src: est.fotos[c.id], contener: true };
        if (c.e && /^[a-z0-9-]+\.(webp|svg)$/.test(c.img || '')) return { src: `album/especiales/${c.img}`, contener: c.enc === 'c' };
        if (/^\d{5,25}\/(a_)?[0-9a-f]{32}$/.test(c.a || '')) return { src: `https://cdn.discordapp.com/avatars/${c.a}.webp?size=128`, contener: false };
        return { src: FALLBACK, contener: true };
    }

    // Mitad de un mapa (o de un banner partido a lo alto) o un cuarto de uno en 2×2: el dibujo llena la carta y el marco va solo por
    // los lados de afuera, así las piezas juntas se ven como uno solo, sin corte. El SVG mide lo que las piezas juntas: cada una
    // muestra su parte. Un mapa de una sola carta lleva el marco entero ('h': la carta va acostada)
    let numClipMapa = 0;
    const NOMBRE_MITAD = { i: 'mitad izquierda', d: 'mitad derecha', a: 'mitad superior', b: 'mitad inferior', h: 'carta acostada', v: 'carta entera',
        ai: 'cuarto de arriba a la izquierda', ad: 'cuarto de arriba a la derecha', bi: 'cuarto de abajo a la izquierda', bd: 'cuarto de abajo a la derecha' };
    function crearCartaMapa(c, rz) {
        const W = 120.768, H = 158.075, R = 7, B = 2.4, X = 12, lado = c.m, S = n => n.toFixed(2);
        const [cw, ch] = lado === 'h' ? [H, W] : [W, H];
        const el = (tag, attrs, texto) => {
            const e = document.createElementNS(NS, tag);
            for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
            if (texto != null) e.textContent = texto;
            return e;
        };
        const svg = el('svg', { viewBox: `0 0 ${cw} ${ch}`, class: 'carta-svg', role: 'img', 'aria-label': `${c.id} ${c.n} ${c.s} (${NOMBRE_MITAD[lado]}) · ${nombreRz(rz)}` });
        // Dónde va la pieza en el mapa entero: en la columna de la derecha, en la fila de abajo, y si el mapa tiene dos columnas o dos filas
        const derecha = ['d', 'ad', 'bd'].includes(lado), abajo = ['b', 'bi', 'bd'].includes(lado);
        const dosCol = ['i', 'd', ...CUARTOS].includes(lado), dosFil = ['a', 'b', ...CUARTOS].includes(lado);
        // Forma y marco: un rectángulo redondeado que sigue de largo por los lados del corte (fuera de la carta), así esos lados
        // quedan rectos y sin marco
        const iz = dosCol && derecha, de = dosCol && !derecha, ar = dosFil && abajo, ab = dosFil && !abajo;
        const [fx, fy, fw, fh] = [iz ? -X : 0, ar ? -X : 0, cw + (iz || de ? X : 0), ch + (ar || ab ? X : 0)];
        const id = `alb-mapa-${++numClipMapa}`;
        const clip = el('clipPath', { id });
        clip.appendChild(el('rect', { x: fx, y: fy, width: S(fw), height: S(fh), rx: R }));
        // Todo se recorta al borde de la carta (.carta-svg deja ver lo de afuera): lo que sigue de largo no pisa a la otra pieza
        const borde = el('clipPath', { id: `${id}-c` });
        borde.appendChild(el('rect', { width: cw, height: ch }));
        const carta = el('g', { 'clip-path': `url(#${id}-c)` });
        const dentro = el('g', { 'clip-path': `url(#${id})` });
        const { src } = imagenCentro(c);
        const imagen = attrs => {
            const img = el('image', attrs);
            img.addEventListener('error', () => img.remove());
            img.setAttribute('href', src);
            return img;
        };
        dentro.append(el('rect', { width: cw, height: ch, fill: '#1b2427' }));
        // Vitrina: la foto entera sobre la franja del texto, sea cual sea su forma; lo que sobra se llena con la misma foto desenfocada
        if (esVitrina(c)) dentro.append(imagen({ width: cw, height: ch, preserveAspectRatio: 'xMidYMid slice', style: 'filter:blur(5px);opacity:.55' }),
            imagen({ width: cw, height: S(ch - 24), preserveAspectRatio: 'xMidYMid meet' }));
        else dentro.append(imagen({ x: derecha ? S(-W) : 0, y: abajo ? S(-H) : 0, width: S(dosCol ? 2 * W : cw), height: S(dosFil ? 2 * H : ch), preserveAspectRatio: 'none' }));
        // Abajo, junto al corte: el nombre en la izquierda y el tipo en la derecha (juntas se leen seguidas). A lo alto y en 2×2, abajo
        // de todo; en una sola carta, al centro
        const texto = { i: ['end', c.n, '◀ MITAD IZQUIERDA'], d: ['start', c.s, 'MITAD DERECHA ▶'], b: ['end', c.n, c.s], h: ['middle', c.n, c.s],
            v: ['middle', c.n, c.s], bi: ['end', c.n, '◀ CUARTO 3 DE 4'], bd: ['start', c.s, 'CUARTO 4 DE 4 ▶'] }[lado];
        if (texto && !esTrofeo(c)) { // el trofeo ya trae su nombre en la placa
            let [ancla, l1, l2] = texto, tam = 9.5;
            // El texto de la vitrina es el del mensaje: si es largo va en dos líneas, del tamaño en que cabe la más larga
            const dos = esVitrina(c) && [...l1].length > 20;
            if (dos) {
                [l1, l2] = partir(l1);
                tam = Math.min(8.5, ((cw - 12) / Math.max([...l1].length, [...l2].length) - .6) / .5).toFixed(1);
            }
            const x = ancla === 'end' ? cw - 6 : ancla === 'start' ? 6 : cw / 2;
            dentro.append(el('rect', { y: S(ch - 24), width: cw, height: 24, fill: 'rgba(0,0,0,.5)' }),
                el('text', { x: S(x), y: S(ch - (dos ? 14 : 13)), 'text-anchor': ancla, 'font-family': 'Oswald,sans-serif', 'font-size': tam, fill: '#fff', 'letter-spacing': '.6' }, l1),
                el('text', { x: S(x), y: S(ch - 5), 'text-anchor': ancla, 'font-family': 'Oswald,sans-serif', 'font-size': dos ? tam : '5.6', fill: dos ? '#fff' : colorRz(rz), 'letter-spacing': dos ? '.6' : '.8' }, l2));
        }
        // El número, en la esquina de afuera
        const m = B / 2, numX = derecha ? cw - 5 - 24 : 5, numY = abajo ? ch - 24 - 15 : 4;
        carta.append(dentro,
            el('rect', { x: S(fx + m), y: S(fy + m), width: S(fw - B), height: S(fh - B), rx: S(R - m), fill: 'none', stroke: colorRz(rz), 'stroke-width': B }),
            el('rect', { x: S(numX), y: S(numY), width: 24, height: 11, rx: 3, fill: 'rgba(0,0,0,.6)', stroke: colorRz(rz), 'stroke-width': '.6' }),
            el('text', { x: S(numX + 12), y: S(numY + 8.4), 'text-anchor': 'middle', 'font-family': 'Oswald,sans-serif', 'font-size': '7.5', fill: '#fff' }, c.id));
        svg.append(clip, borde, carta);
        return svg;
    }

    function crearCarta(c, rz, rolOrigen) {
        if (esMapa(c)) return crearCartaMapa(c, rz);
        const svg = (rz === 'legendaria' ? est.tpl.l : est.tpl.b).cloneNode(true);
        svg.setAttribute('class', 'carta-svg');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `${etiquetaCarta(c)} ${c.n || ''} · ${nombreRz(rz)}`);
        const tono = est.rarezas[rz] && est.rarezas[rz].tono;
        if (rz !== 'legendaria' && tono) svg.querySelectorAll('[data-c=marco]').forEach(u => u.setAttribute('filter', `url(#alb-tono-${rz})`));
        const numero = c.id;
        const tamNum = numero.length <= 2 ? 18 : numero.length === 3 ? 16 : numero.length === 4 ? 13.5 : 11;
        svg.querySelectorAll('[data-c=numero]').forEach(t => { t.textContent = numero; t.setAttribute('font-size', tamNum); });
        const [l1, l2, sub] = lineasCarta(c, rolOrigen);
        ponerTexto($('[data-c=nombre1]', svg), l1, 17);
        if (sub) ponerSubtitulo($('[data-c=nombre2]', svg), l2);
        else ponerTexto($('[data-c=nombre2]', svg), l2, 17);

        const g = $('[data-c=centro]', svg);
        const fondo = document.createElementNS(NS, 'circle');
        fondo.setAttribute('cx', CENTRO.cx); fondo.setAttribute('cy', CENTRO.cy); fondo.setAttribute('r', CENTRO.r);
        fondo.setAttribute('fill', '#101417');
        const kit = kitDe(c);
        if (kit) {
            g.append(fondo, svgAvatarHaxball(kit.colores.map(x => `#${x}`), kit.angulo, `#${kit.texto}`, CENTRO.cx, CENTRO.cy, CENTRO.r * 0.92));
            return svg;
        }
        if (esSticker(c) || esAudio(c) || esAnimada(c)) {
            g.appendChild(fondo); // la imagen o el emoji va encima (envolverCarta)
            return svg;
        }
        if (conVideo(c)) {
            // El video va encima (envolverCarta); esto se ve mientras carga o si no hay video
            const color = fondo.cloneNode();
            color.setAttribute('fill', 'url(#alb-croma)');
            color.setAttribute('opacity', '.55');
            const play = document.createElementNS(NS, 'path');
            play.setAttribute('d', `M${CENTRO.cx - 7} ${CENTRO.cy - 10}L${CENTRO.cx + 10} ${CENTRO.cy}L${CENTRO.cx - 7} ${CENTRO.cy + 10}Z`);
            play.setAttribute('fill', 'rgba(255,255,255,.85)');
            g.append(fondo, color, play);
            return svg;
        }
        const { src, contener } = imagenCentro(c);
        const img = document.createElementNS(NS, 'image');
        const lado = contener ? CENTRO.r * 1.5 : CENTRO.r * 2;
        img.setAttribute('x', (CENTRO.cx - lado / 2).toFixed(2));
        img.setAttribute('y', (CENTRO.cy - lado / 2).toFixed(2));
        img.setAttribute('width', lado.toFixed(2));
        img.setAttribute('height', lado.toFixed(2));
        img.setAttribute('preserveAspectRatio', contener ? 'xMidYMid meet' : 'xMidYMid slice');
        img.setAttribute('clip-path', 'url(#alb-centro)');
        img.addEventListener('error', () => { if (img.getAttribute('href') !== FALLBACK) img.setAttribute('href', FALLBACK); });
        img.setAttribute('href', src);
        g.append(fondo, img);
        return svg;
    }

    // Video de una cromática (URL de Discord, de /api/album/cromaticas): solo del CDN de Discord
    const URL_DISCORD = /^https:\/\/(cdn|media)\.discordapp\.(com|net)\/[^\s"'<>]+$/;
    const videoDe = c => { const v = est.videos[c.id]; return v && URL_DISCORD.test(v.video || '') ? v : null; };

    // Video de una cromática o imagen de un sticker: va en el círculo, entre el fondo de la carta y lo de encima (degradado,
    // TOROHAX y textos), que pasa a una segunda capa del mismo tamaño. Así el giro de color del marco cromático no lo cambia
    function ponerEncima(div, svg, medio) {
        const arriba = svg.cloneNode(true);
        arriba.classList.add('arriba');
        arriba.removeAttribute('role');
        arriba.setAttribute('aria-hidden', 'true');
        const centro = $('[data-c=centro]', svg), centroArriba = $('[data-c=centro]', arriba);
        while (centro.nextSibling) centro.nextSibling.remove();
        while (centroArriba.previousSibling) centroArriba.previousSibling.remove();
        centroArriba.remove();
        div.append(medio, arriba);
    }
    // El video se reproduce al pasar el mouse, en la ventana de la carta y al abrir el sobre
    function ponerVideo(div, svg, v) {
        const video = crear('video', 'carta-video');
        Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'none' });
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        if (v.poster && URL_DISCORD.test(v.poster)) video.poster = v.poster;
        video.src = v.video;
        ponerEncima(div, svg, video);
        div.addEventListener('pointerenter', () => video.play().catch(() => {}));
        div.addEventListener('pointerleave', () => { if (!div.closest('.capa, .apertura')) video.pause(); });
    }
    // Sticker del Discord (st = "<id>.png" o "<id>.gif"): los PNG (también los animados) del CDN, los GIF de media.discordapp.net
    const urlSticker = c => {
        const m = /^(\d{5,25})\.(png|gif)$/.exec(c.st || '');
        return m && (m[2] === 'gif' ? `https://media.discordapp.net/stickers/${m[1]}.gif` : `https://cdn.discordapp.com/stickers/${m[1]}.png`);
    };
    function ponerSticker(div, svg, url, logo) {
        const img = crear('img', 'carta-video carta-sticker');
        img.alt = '';
        img.loading = 'lazy';
        img.addEventListener('error', () => img.remove());
        img.src = url;
        if (logo) img.style.padding = '4%'; // redondo: llena más el círculo que un sticker
        ponerEncima(div, svg, img);
    }
    // Emoji asignado a un audio del soundboard: emoji custom del CDN de Discord, emoji unicode o ícono de sonido por defecto
    function crearFallbackAudio() {
        const box = crear('div', 'carta-video carta-emoji');
        box.setAttribute('aria-hidden', 'true');
        box.appendChild(crear('i', 'fa-solid fa-volume-high'));
        return box;
    }
    function ponerAudioEmoji(div, svg, c) {
        if (/^\d{5,25}$/.test(c.emi || '')) {
            const img = crear('img', 'carta-video carta-sticker');
            img.alt = '';
            img.loading = 'lazy';
            img.addEventListener('error', () => img.replaceWith(crearFallbackAudio()));
            img.src = `https://cdn.discordapp.com/emojis/${c.emi}.webp?size=128&animated=true`;
            ponerEncima(div, svg, img);
            return;
        }
        if (c.em && typeof c.em === 'string') {
            const box = crear('div', 'carta-video carta-emoji');
            box.setAttribute('aria-hidden', 'true');
            box.appendChild(crear('span', null, c.em));
            ponerEncima(div, svg, box);
            return;
        }
        ponerEncima(div, svg, crearFallbackAudio());
    }
    const reproducir = el => el.querySelectorAll('video.carta-video').forEach(v => v.play().catch(() => {}));
    const pausar = el => el.querySelectorAll('video.carta-video').forEach(v => v.pause());

    // Carta con sus sellos (EXCLUSIVA, cantidad). Exclusiva: su rareza ya no es la del catálogo o salió del álbum
    function envolverCarta(c, rz, o = {}) {
        const div = crear('div', `carta r-${rz}${esMapa(c) ? ` mapa-${c.m}` : ''}`);
        const exclusiva = !!c.fantasma || c.r !== rz;
        const svg = crearCarta(c, rz, exclusiva ? o.rolOrigen : null);
        div.appendChild(svg);
        const v = conVideo(c) && videoDe(c);
        if (v) ponerVideo(div, svg, v);
        const st = esSticker(c) ? urlSticker(c) : esAnimada(c) && imagenCentro(c).src;
        if (st) ponerSticker(div, svg, st, esAnimada(c));
        else if (esAudio(c)) ponerAudioEmoji(div, svg, c);
        if (exclusiva) div.appendChild(crear('span', 'sello', 'EXCLUSIVA'));
        if (o.cantidad > 1) div.appendChild(crear('span', 'cant', `×${o.cantidad}`));
        if (o.noTiene) div.classList.add('no-tiene');
        return div;
    }

    // ---------- Inventario (lo mismo que revisa bot.js) ----------
    const figuritas = () => est.estado.figuritas;
    const pegadaDe = cardId => est.estado.pegadas[cardId];
    const sinActualizarDe = cardId => (est.estado.pegadasSinActualizar || {})[cardId];
    const variantes = cardId => figuritas().filter(f => f.cardId === cardId);
    const disponibles = f => f.cantidad - (pegadaDe(f.cardId) === f.key ? 1 : 0);
    const esExclusiva = f => { const c = est.porId.get(f.cardId); return !c || c.r !== f.rareza; };
    const puedeActualizar = (c, f) => !!(c && !c.fantasma && est.porId.has(c.id) && f && pegadaDe(c.id) === f.key && f.rareza !== c.r && sinActualizarDe(c.id) !== f.key);
    const repetidas = f => (pegadaDe(f.cardId) ? disponibles(f) : f.cantidad - 1);
    // Sobre de bienvenida, del domingo o de los VIP por reclamar (regalos no viene con un backend anterior)
    const hayRegalo = () => { const g = est.estado.regalos; return !!g && !!(g.inicial || g.domingo || g.vip || g.vipCromatico); };
    // Espacios vacíos del álbum que ya puedes llenar (en el orden del álbum)
    const porPegar = () => est.cat.cartas.filter(c => !pegadaDe(c.id) && variantes(c.id).length);
    const ordenFigu = (a, b) => (est.orden.has(a.cardId) ? est.orden.get(a.cardId) : 1e9) - (est.orden.has(b.cardId) ? est.orden.get(b.cardId) : 1e9)
        || a.cardId.localeCompare(b.cardId) || (est.rango[a.rareza] - est.rango[b.rareza]);

    // ---------- Sonidos (Web Audio, sin archivos) ----------
    const sonido = (() => {
        let ctx = null, salida = null;
        let activo = localStorage.getItem('toroHaxAlbumSonido') !== '0';
        // El navegador solo deja sonar después de un toque: se crea o se reanuda en cada pointerdown (conectar)
        function audio() {
            if (!activo) return null;
            if (!ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                ctx = new AC();
                salida = ctx.createGain();
                salida.gain.value = 0.55;
                salida.connect(ctx.destination);
            }
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            return ctx;
        }
        // Ruido blanco; con grano, a golpes desparejos (las fibras del papel al rasgarse)
        function ruido(seg, grano) {
            const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seg), ctx.sampleRate);
            const d = b.getChannelData(0);
            const paso = grano ? Math.max(1, Math.floor(ctx.sampleRate * grano)) : 0;
            let amp = 1;
            for (let i = 0; i < d.length; i++) {
                if (paso && i % paso === 0) amp = 0.2 + 0.8 * Math.random() ** 2;
                d[i] = (Math.random() * 2 - 1) * amp;
            }
            const s = ctx.createBufferSource();
            s.buffer = b;
            return s;
        }
        function volumen(t0, ataque, dur, vol) {
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(vol, t0 + ataque);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            g.connect(salida);
            return g;
        }
        function filtro(tipo, desde, hasta, t0, dur, q = 0.9) {
            const f = ctx.createBiquadFilter();
            f.type = tipo;
            f.Q.value = q;
            f.frequency.setValueAtTime(desde, t0);
            if (hasta) f.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
            return f;
        }
        return {
            get activo() { return activo; },
            alternar() { activo = !activo; localStorage.setItem('toroHaxAlbumSonido', activo ? '1' : '0'); if (activo) audio(); return activo; },
            despertar: audio,
            rasgar() {
                if (!audio()) return;
                const t = ctx.currentTime, s = ruido(0.62, 0.006);
                s.connect(filtro('bandpass', 1100, 4200, t, 0.55)).connect(volumen(t, 0.03, 0.62, 0.9));
                s.start(t);
            },
            voltear() {
                if (!audio()) return;
                const t = ctx.currentTime, s = ruido(0.2);
                s.connect(filtro('bandpass', 800, 3600, t, 0.16, 0.7)).connect(volumen(t, 0.025, 0.2, 0.3));
                s.start(t);
            },
            // Campanitas al dar vuelta una figurita rara: más notas cuanto más rara
            brillo(rareza) {
                const notas = { super_rara: 2, epica: 3, mitica: 4, legendaria: 6, cromatica: 6 }[rareza];
                if (!notas || !audio()) return;
                const t = ctx.currentTime, largo = rareza === 'legendaria' || rareza === 'cromatica' ? 1.5 : 0.9;
                [1046.5, 1318.5, 1568, 2093, 2637, 3136].slice(0, notas).forEach((hz, i) => {
                    const o = ctx.createOscillator(), ti = t + i * 0.09;
                    o.type = 'triangle';
                    o.frequency.value = hz;
                    o.connect(volumen(ti, 0.01, largo, 0.2));
                    o.start(ti);
                    o.stop(ti + largo + 0.05);
                });
            },
            // Pegar: el golpe de la mano sobre la hoja y el papel
            pegar() {
                if (!audio()) return;
                const t = ctx.currentTime, o = ctx.createOscillator(), s = ruido(0.09);
                o.type = 'sine';
                o.frequency.setValueAtTime(150, t);
                o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
                o.connect(volumen(t, 0.004, 0.17, 0.8));
                o.start(t);
                o.stop(t + 0.2);
                s.connect(filtro('lowpass', 1800, 0, t, 0)).connect(volumen(t, 0.003, 0.09, 0.45));
                s.start(t);
            }
        };
    })();

    // Reproductor de audios cromáticos (CA#): se baja por fetch() para aprovechar Cache-Control immutable (y Cloudflare)
    // sin peticiones Range repetidas; el blob URL queda en RAM durante la sesión para repetirlo al instante
    const audioCarta = (() => {
        const blobs = new Map();
        let actual = null, botonActivo = null, seq = 0;

        const marcar = (b, sonando, cargando) => {
            if (!b || !b.isConnected) return;
            b.classList.toggle('sonando', !!sonando);
            b.disabled = !!cargando;
            const ico = cargando ? 'fa-spinner fa-spin' : sonando ? 'fa-stop' : 'fa-volume-high';
            const txt = cargando ? ' Cargando...' : sonando ? ' Detener sonido' : ' Reproducir sonido';
            b.replaceChildren(crear('i', `fa-solid ${ico}`), document.createTextNode(txt));
        };

        function detener() {
            seq++;
            if (actual) {
                actual.onended = actual.onerror = null;
                actual.pause();
                actual.currentTime = 0;
                actual = null;
            }
            if (botonActivo) { marcar(botonActivo, false, false); botonActivo = null; }
        }

        async function cargarBlob(soundId) {
            if (blobs.has(soundId)) return blobs.get(soundId);
            const r = await fetch(`${API}/api/album/sonidos/${soundId}`);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const url = URL.createObjectURL(await r.blob());
            blobs.set(soundId, url);
            return url;
        }

        async function reproducirSonido(c, boton, { auto = false } = {}) {
            const soundId = /^\d{15,25}$/.test(c.snd || '') ? c.snd : '';
            if (!soundId) return;
            if (boton && boton === botonActivo && actual && !actual.paused) { detener(); return; }
            detener();
            const turno = ++seq;
            botonActivo = boton || null;
            const yaEnRam = blobs.has(soundId);
            if (!yaEnRam) marcar(botonActivo, false, true);
            try {
                const url = yaEnRam ? blobs.get(soundId) : await cargarBlob(soundId);
                if (turno !== seq) return;
                const a = new Audio(url);
                a.volume = typeof c.vol === 'number' && c.vol >= 0.05 && c.vol <= 1 ? c.vol : 1;
                actual = a;
                a.onended = () => { if (turno === seq) detener(); };
                a.onerror = () => { if (turno === seq) { detener(); if (!auto) aviso('No se pudo reproducir el sonido.', 'error'); } };
                marcar(botonActivo, true, false);
                await a.play();
            } catch (e) {
                if (turno !== seq) return;
                detener();
                if (!auto) aviso(e && e.name === 'NotSupportedError' ? 'Este navegador no soporta el formato de este audio.' : 'No se pudo reproducir el sonido.', 'error');
            }
        }

        return { reproducir: reproducirSonido, detener };
    })();

    // ---------- Avisos ----------
    let avisoTimer = null;
    function aviso(msg, tipo) {
        if (!msg) return;
        const el = $('#avisoAlb');
        el.textContent = msg;
        el.className = `aviso-alb ver ${tipo || ''}`;
        clearTimeout(avisoTimer);
        avisoTimer = setTimeout(() => { el.className = 'aviso-alb'; }, 3800);
    }

    // ---------- Menú ----------
    function pintarDatos() {
        const e = est.estado;
        $('#datoTc').textContent = fmt(e.torocoins);
        const sinAbrir = e.sobresSinAbrir + (e.sobresCromaticos || 0);
        $('#datoSobres').textContent = fmt(sinAbrir);
        const b = $('#burbujaSobres');
        b.hidden = !sinAbrir;
        b.textContent = sinAbrir;
        const total = est.cat.cartas.length;
        const hechas = est.cat.cartas.filter(c => pegadaDe(c.id)).length;
        $('#datoProgreso').textContent = `${fmt(hechas)} / ${fmt(total)}`;
        $('#barraProgreso').style.width = `${total ? (100 * hechas / total).toFixed(2) : 0}%`;
        $('#icoRegalo').hidden = !hayRegalo();
        const n = porPegar().length;
        $('#numPorPegar').textContent = fmt(n);
        $('#btnPorPegar').disabled = !n;
    }

    function pintarSonido() {
        const b = $('#btnSonido');
        $('i', b).className = `fa-solid ${sonido.activo ? 'fa-volume-high' : 'fa-volume-xmark'}`;
        $('b', b).textContent = sonido.activo ? 'Sí' : 'No';
        b.setAttribute('aria-pressed', String(sonido.activo));
    }

    function mostrarVista(v) {
        est.vista = v;
        document.querySelectorAll('.alb-nav button').forEach(b => b.classList.toggle('activa', b.dataset.vista === v));
        $('#vistaAlbum').hidden = v !== 'album';
        $('#vistaFiguritas').hidden = v !== 'figuritas';
        $('#vistaSobres').hidden = v !== 'sobres';
        if (v === 'album') pintarLibro();
        if (v === 'figuritas') pintarFiguritas();
        if (v === 'sobres') pintarSobres();
        if (location.hash !== `#${v}`) history.replaceState(null, '', `#${v}`);
    }

    function refrescarVista() {
        pintarDatos();
        mostrarVista(est.vista);
    }

    // ---------- Libro ----------
    const doble = () => anchoDoble.matches;

    // Secciones en orden (cada una empieza en una página nueva). En Especiales, cada grupo (camisetas, escudos, mapas…) va en sus
    // propias páginas. ToroMundial son dos páginas con su propio orden (p de cada carta)
    const NOMBRE_SECCION = { premios: 'Premios', vitrina: 'Vitrina', especiales: 'Especiales', jugadores: 'Jugadores', toromundial: 'ToroMundial', toromatch: 'ToroMatch', stickers: 'Stickers', audios: 'Audios' };
    const seccionDe = c => (esPremio(c) ? 'premios' : esVitrina(c) ? 'vitrina' : esToroMundial(c) ? 'toromundial' : esSticker(c) ? 'stickers' : esAudio(c) ? 'audios' : esCromatica(c) ? 'toromatch' : c.e ? 'especiales' : 'jugadores');
    const TITULO_GRUPO = { camisetas: 'CAMISETAS', escudos: 'ESCUDOS', especiales: 'ESPECIALES' };
    const LUGARES_PAG1 = ['logo', 'mapa', 'banner', 'mejor'];

    function armarPaginas() {
        const paginas = [{ tipo: 'portada' }];
        est.paginaDe.clear();
        est.inicio = {};
        const poner = (p, cartas) => {
            if (!(p.seccion in est.inicio)) est.inicio[p.seccion] = paginas.length;
            cartas.forEach(c => est.paginaDe.set(c.id, paginas.length));
            paginas.push(p);
        };
        const agregar = (lista, seccion, titulo) => {
            for (let i = 0; i < lista.length; i += POR_PAGINA) {
                const cartas = lista.slice(i, i + POR_PAGINA);
                poner({ tipo: 'grid', seccion, titulo, cartas }, cartas);
            }
        };
        // Premios: cada trofeo pegado a sus ganadores en una fila (hasta 3 cartas; los que no caben siguen en la fila de abajo), hasta
        // MAPAS_POR_PAGINA filas por página
        const filasPremio = [];
        for (const c of est.premios) {
            const ultima = filasPremio[filasPremio.length - 1];
            if (!ultima || esTrofeo(c) || ultima.cartas.length >= 3) filasPremio.push({ cartas: [c] });
            else ultima.cartas.push(c);
        }
        for (let i = 0; i < filasPremio.length; i += MAPAS_POR_PAGINA) {
            const filas = filasPremio.slice(i, i + MAPAS_POR_PAGINA), cartas = filas.flatMap(f => f.cartas);
            poner({ tipo: 'premios', seccion: 'premios', titulo: 'PREMIOS', cartas, filas }, cartas);
        }
        // Mapas: los de dos mitades juntas (izquierda y la derecha que la sigue), uno por fila; los de una sola carta, de a varios en
        // una fila si caben; los de 2×2, sus cuatro cuartos en dos filas. Hasta MAPAS_POR_PAGINA filas por página.
        // La vitrina va igual: todas son de una sola carta
        const agregarMapas = (lista, seccion, titulo) => {
            const filas = [];
            lista.forEach(c => {
                const tipo = CUARTOS.includes(c.m) ? 'cuadro' : ANCHO_SUELTA[c.m] ? 'sueltas' : 'par';
                const ultima = filas[filas.length - 1], cartas = ultima && ultima.tipo === tipo ? ultima.cartas : null;
                const cabe = cartas && (tipo === 'cuadro' ? cartas.length < 4 : tipo === 'sueltas'
                    ? cartas.reduce((t, x) => t + ANCHO_SUELTA[x.m], ANCHO_SUELTA[c.m]) <= 3 : c.m === 'd' && cartas.length === 1 && cartas[0].m === 'i');
                if (cabe) cartas.push(c);
                else filas.push({ tipo, cartas: [c] });
            });
            let hoja = [], alto = 0;
            const cerrarHoja = () => {
                const cartas = hoja.flatMap(f => f.cartas);
                if (cartas.length) poner({ tipo: 'map', seccion, titulo, cartas, filas: hoja }, cartas);
                hoja = []; alto = 0;
            };
            for (const f of filas) {
                const h = f.tipo === 'cuadro' ? 2 : 1;
                if (alto + h > MAPAS_POR_PAGINA) cerrarHoja();
                hoja.push(f);
                alto += h;
            }
            cerrarHoja();
        };
        agregarMapas(est.vitrina, 'vitrina', 'VITRINA');
        const grupos = new Map();
        for (const c of est.especiales.filter(c => !esMapa(c))) {
            const g = TITULO_GRUPO[c.g] ? c.g : 'especiales';
            if (!grupos.has(g)) grupos.set(g, []);
            grupos.get(g).push(c);
        }
        for (const [g, lista] of grupos) agregar(lista, 'especiales', TITULO_GRUPO[g]);
        agregarMapas(est.especiales.filter(esMapa), 'especiales', 'MAPAS');
        agregar(est.jugadores, 'jugadores', 'JUGADORES');
        const pag1 = est.toromundial.filter(c => LUGARES_PAG1.includes(c.p)), pag2 = est.toromundial.filter(c => !LUGARES_PAG1.includes(c.p));
        if (pag1.length) poner({ tipo: 'tm1', seccion: 'toromundial', titulo: 'TOROMUNDIAL', cartas: pag1 }, pag1);
        if (pag2.length) poner({ tipo: 'tm7', seccion: 'toromundial', titulo: 'TOROMUNDIAL · 7 IDEAL', cartas: pag2 }, pag2);
        agregar(est.cromaticas, 'toromatch', 'TOROMATCH');
        agregar(est.stickers, 'stickers', 'STICKERS');
        agregar(est.audios, 'audios', 'AUDIOS');
        if (paginas.length % 2) paginas.push({ tipo: 'contra' });
        est.paginas = paginas;
    }
    const seccionPagina = p => (p.tipo === 'portada' ? 'portada' : p.seccion);

    // Toda página mide lo que una de 3×3 figuritas con su título: un relleno invisible de ese tamaño va en la misma celda que el
    // contenido (si el contenido es más alto, como la portada en un celular, la página crece)
    function relleno() {
        const r = crear('div', 'pagina-relleno');
        r.setAttribute('aria-hidden', 'true');
        const grid = crear('div', 'pagina-grid');
        for (let k = 0; k < POR_PAGINA; k++) grid.appendChild(crear('div', 'hueco-relleno'));
        r.append(crear('div', 'pagina-titulo', '\u00a0'), grid);
        return r;
    }
    // Fondo apenas visible: el logo de ToroHax; en ToroMundial, su banner, y en el 7 ideal, la cancha
    const FONDO_PAGINA = { tm1: 'fondo-mundial', tm7: 'fondo-cancha' };
    // 7 ideal sobre la cancha (centro de cada carta, en % de la cancha): de abajo hacia arriba arquero, defensas, medios y
    // delanteros, y el capitán en la esquina
    const LUGARES_7 = { gk: [[50, 87.5]], def: [[26, 62.5], [74, 62.5]], med: [[38, 37.5], [62, 37.5]], del: [[26, 12.5], [74, 12.5]], cap: [[12, 87.5]] };

    function cuerpoPagina(p) {
        if (p.tipo === 'premios') {
            // En escalera: izquierda, derecha, izquierda (.premio-fila en album.html)
            const grid = crear('div', 'pagina-mapas');
            for (const fila of p.filas) {
                const w = crear('div', 'par premio-fila');
                w.style.setProperty('--n', fila.cartas.length);
                fila.cartas.forEach(c => w.appendChild(renderHueco(c)));
                grid.appendChild(w);
            }
            return grid;
        }
        if (p.tipo === 'map') {
            const grid = crear('div', 'pagina-mapas');
            for (const fila of p.filas) {
                const par = crear('div', { par: 'mapa-par par', cuadro: 'mapa-cuadro par', sueltas: 'mapa-sueltas' }[fila.tipo]);
                fila.cartas.forEach(c => par.appendChild(renderHueco(c)));
                grid.appendChild(par);
            }
            return grid;
        }
        if (p.tipo === 'tm1') {
            // Fila 1: logo y mapa (doble). Filas 2 y 3: el banner (doble, a lo alto) y los 4 mejores
            const grid = crear('div', 'pagina-grid tm-1');
            const de = lugar => p.cartas.filter(c => c.p === lugar);
            const par = (lista, clase) => {
                const w = crear('div', `par ${clase}`);
                lista.forEach(c => w.appendChild(renderHueco(c)));
                grid.appendChild(w);
            };
            de('logo').forEach(c => { const h = renderHueco(c); h.classList.add('tm-logo'); grid.appendChild(h); });
            par(de('mapa'), 'tm-mapa');
            par(de('banner'), 'tm-banner');
            de('mejor').slice(0, 4).forEach((c, k) => {
                const h = renderHueco(c);
                h.style.gridArea = `${2 + (k >> 1)} / ${2 + (k & 1)}`;
                grid.appendChild(h);
            });
            return grid;
        }
        if (p.tipo === 'tm7') {
            const cancha = crear('div', 'tm-cancha');
            const usados = {};
            for (const c of p.cartas) {
                const k = usados[c.p] || 0;
                usados[c.p] = k + 1;
                const lugar = (LUGARES_7[c.p] || [])[k];
                if (!lugar) continue;
                const h = renderHueco(c);
                h.style.left = `${lugar[0]}%`;
                h.style.top = `${lugar[1]}%`;
                cancha.appendChild(h);
            }
            return cancha;
        }
        const grid = crear('div', 'pagina-grid');
        p.cartas.forEach(c => grid.appendChild(renderHueco(c)));
        return grid;
    }

    function renderPagina(i) {
        const p = est.paginas[i];
        const el = crear('div', `pagina ${i % 2 ? 'der' : 'izq'}`);
        const cuerpo = crear('div', 'pagina-cuerpo');
        const contenido = crear('div', 'pagina-contenido');
        cuerpo.append(relleno(), contenido);
        el.appendChild(cuerpo);
        if (!p) { el.classList.add('pagina-vacia'); return el; }
        if (p.tipo === 'portada' || p.tipo === 'contra') {
            contenido.classList.add('portada');
            const img = crear('img'); img.src = 'logo_torohax.png'; img.alt = '';
            const h = crear('h2', null, p.tipo === 'portada' ? 'ÁLBUM' : '¡SIGUE JUNTANDO!');
            const sub = crear('small', null, p.tipo === 'portada' ? 'TOROHAX 2026' : 'SOBRES · TIENDA · CAMBIOS');
            h.appendChild(sub);
            contenido.append(img, h);
            if (p.tipo === 'portada') {
                const total = est.cat.cartas.length;
                const hechas = est.cat.cartas.filter(c => pegadaDe(c.id)).length;
                contenido.appendChild(crear('div', 'avance', `${fmt(hechas)} de ${fmt(total)} figuritas pegadas`));
                const ley = crear('div', 'leyenda');
                for (const r of rarezasEnOrden()) {
                    const s = crear('span', null, `${r.nombre} · ${textoProb(r)}`);
                    s.style.setProperty('--c', r.color);
                    ley.appendChild(s);
                }
                contenido.appendChild(ley);
            } else {
                contenido.appendChild(crear('p', null, 'Cambia tus repetidas con otros jugadores en Discord: /intercambio.'));
            }
            return el;
        }
        el.classList.add(FONDO_PAGINA[p.tipo] || 'fondo-logo');
        const titulo = crear('div', 'pagina-titulo', p.titulo);
        const primera = p.cartas[0], ultima = p.cartas[p.cartas.length - 1];
        titulo.appendChild(crear('small', null, `${etiquetaCarta(primera)} – ${etiquetaCarta(ultima)}`));
        contenido.append(titulo, cuerpoPagina(p));
        el.appendChild(crear('span', 'pagina-num', String(i + 1)));
        return el;
    }

    // La cromática no sale entre las figuritas del sobre (prob 0): es una más, aparte. En las tablas va al final
    const rarezasEnOrden = () => [...est.cat.rarezas.filter(r => r.id !== 'cromatica'), ...est.cat.rarezas.filter(r => r.id === 'cromatica')];
    const textoProb = r => (r.id === 'cromatica' ? `${String(est.cat.probCromatica || 0).replace('.', ',')}% (una extra por sobre)` : `${String(r.prob).replace('.', ',')}%`);

    function renderHueco(c) {
        const h = crear('button', esMapa(c) ? `hueco mapa-${c.m}` : 'hueco');
        h.type = 'button';
        h.dataset.id = c.id;
        const pegada = pegadaDe(c.id);
        if (pegada) {
            const f = figuritas().find(x => x.key === pegada);
            h.classList.add('lleno');
            h.appendChild(envolverCarta(c, pegada.slice(pegada.indexOf(':') + 1), { rolOrigen: f && f.rolOrigen }));
            if (f && puedeActualizar(c, f)) {
                const act = crear('span', 'hueco-act');
                act.setAttribute('aria-hidden', 'true');
                act.appendChild(crear('i', 'fa-solid fa-arrows-rotate'));
                h.appendChild(act);
                h.title = `${etiquetaCarta(c)} ${c.n} · Nuevo rango disponible (${nombreRz(c.r)})`;
            } else {
                h.title = `${etiquetaCarta(c)} ${c.n}`;
            }
        } else {
            h.append(crear('span', 'hueco-num', c.id), crear('span', 'hueco-nom', c.n));
            if (esPremio(c)) h.appendChild(crear('span', 'hueco-nom', c.s));
            if (variantes(c.id).length) {
                h.classList.add('pegable');
                h.appendChild(crear('span', 'hueco-pegar', 'PEGAR'));
            }
            h.setAttribute('aria-label', `${etiquetaCarta(c)} ${c.n}: ${variantes(c.id).length ? 'la tienes, toca para pegarla' : 'vacío'}`);
        }
        h.addEventListener('click', () => {
            // Con una sola versión no hay nada que elegir: se pega ahí mismo. Con varias, se elige en la ventana
            const vars = variantes(c.id);
            if (!pegadaDe(c.id) && vars.length === 1) pegarAqui(c, vars[0].key, h);
            else abrirCapaCarta(c);
        });
        return h;
    }

    async function pegarAqui(c, key, hueco) {
        if (hueco.classList.contains('pegando')) return;
        hueco.classList.add('pegando');
        const d = await pedirSeguro('/api/album/pegar', { cardId: c.id, key });
        if (!d.success) {
            hueco.classList.remove('pegando');
            return aviso(d.message || 'No se pudo pegar.', 'error');
        }
        est.estado = d;
        pintarDatos();
        sonido.pegar();
        refrescarHueco(c.id, true);
    }

    function normalizarPagina(p) {
        p = Math.max(0, Math.min(p, est.paginas.length - 1));
        return doble() ? p - (p % 2) : p;
    }

    function pintarLibro() {
        const libro = $('#libro');
        est.pagina = normalizarPagina(est.pagina);
        libro.classList.toggle('sola', !doble());
        libro.replaceChildren(...(doble() ? [renderPagina(est.pagina), renderPagina(est.pagina + 1)] : [renderPagina(est.pagina)]));
        pintarBarraLibro();
    }

    function pintarBarraLibro() {
        const total = est.paginas.length;
        const paso = doble() ? 2 : 1;
        $('#pagTexto').textContent = doble() ? `Págs. ${est.pagina + 1}-${est.pagina + 2} / ${total}` : `Pág. ${est.pagina + 1} / ${total}`;
        $('#pagAnterior').disabled = est.pagina <= 0;
        $('#pagSiguiente').disabled = est.pagina + paso >= total;
        // La sección de la última hoja a la vista (la contratapa cuenta como la anterior)
        let ultima = Math.min(est.pagina + paso - 1, total - 1);
        while (ultima > 0 && !seccionPagina(est.paginas[ultima])) ultima--;
        const seccion = seccionPagina(est.paginas[ultima]);
        document.querySelectorAll('#libroSecciones button').forEach(b => b.classList.toggle('activa', b.dataset.ir === seccion));
    }

    // Pasar la hoja: la que se va gira sobre el lomo mostrando en su dorso la página que llega
    function irA(destino, animar = true) {
        destino = normalizarPagina(destino);
        if (destino === est.pagina || est.girando) return;
        const desde = est.pagina;
        est.pagina = destino;
        if (!animar || sinMovimiento.matches || !$('#libro').children.length) return pintarLibro();
        est.girando = true;
        const libro = $('#libro');
        const adelante = destino > desde;
        const hoja = crear('div', `hoja ${adelante ? 'adelante' : 'atras'}`);
        const frente = crear('div', 'cara frente'), dorso = crear('div', 'cara dorso');
        let final;
        if (doble()) {
            const [izq, der] = libro.children;
            const nIzq = renderPagina(destino), nDer = renderPagina(destino + 1);
            if (adelante) { frente.appendChild(der); dorso.appendChild(nIzq); libro.replaceChildren(izq, nDer, hoja); }
            else { frente.appendChild(izq); dorso.appendChild(nDer); libro.replaceChildren(nIzq, der, hoja); }
            final = [nIzq, nDer];
        } else {
            const actual = libro.firstElementChild, nueva = renderPagina(destino);
            if (adelante) { frente.appendChild(actual); libro.replaceChildren(nueva, hoja); }
            else { frente.appendChild(nueva); libro.replaceChildren(actual, hoja); }
            final = [nueva];
        }
        hoja.append(frente, dorso);
        pintarBarraLibro();
        const terminar = () => { libro.replaceChildren(...final); est.girando = false; };
        hoja.addEventListener('animationend', e => { if (e.target === hoja) terminar(); });
        setTimeout(() => { if (est.girando && hoja.isConnected) terminar(); }, 1200); // por si la animación no avisa
    }

    const paginaVisible = p => (doble() ? p === est.pagina || p === est.pagina + 1 : p === est.pagina);

    function buscarCarta(txt) {
        const t = txt.trim().replace(/^#/, '');
        if (!t) return;
        let c = est.porId.get(t.toUpperCase()) || est.porId.get(t);
        if (!c) { const n = norm(t); c = est.cat.cartas.find(x => norm(x.n).includes(n)); }
        if (!c) return aviso('No encontramos esa figurita en el álbum.', 'error');
        if (est.vista !== 'album') mostrarVista('album');
        irA(est.paginaDe.get(c.id), false);
        const h = document.querySelector(`#libro .hueco[data-id="${CSS.escape(c.id)}"]`);
        if (h) { h.classList.add('destacado'); h.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => h.classList.remove('destacado'), 3200); }
    }

    // ---------- Navegación: siguiente para pegar e índice ----------
    function destacarPegables() {
        const huecos = [...document.querySelectorAll('#libro .hueco.pegable')];
        huecos.forEach(h => { h.classList.add('destacado'); setTimeout(() => h.classList.remove('destacado'), 2600); });
        if (huecos[0]) huecos[0].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    // La próxima hoja con espacios para pegar, después de la que se ve (al final vuelve a la primera)
    function irAPorPegar() {
        const paginas = porPegar().map(c => est.paginaDe.get(c.id));
        if (!paginas.length) return aviso('No tienes figuritas nuevas para pegar. ¡Abre un sobre!');
        if (est.vista !== 'album') mostrarVista('album');
        const ultimaVisible = est.pagina + (doble() ? 1 : 0);
        const destino = paginas.find(p => p > ultimaVisible);
        irA(destino === undefined ? paginas[0] : destino);
        setTimeout(destacarPegables, est.girando ? 850 : 0);
    }

    function abrirIndice() {
        const lista = $('#indiceLista');
        lista.replaceChildren();
        const paso = doble() ? 2 : 1;
        let grupo = null, grid = null;
        for (let p = 0; p < est.paginas.length; p += paso) {
            const hojas = est.paginas.slice(p, p + paso);
            const cartas = hojas.flatMap(h => h.cartas || []);
            const conCartas = hojas.find(h => h.cartas);
            const nombre = conCartas ? NOMBRE_SECCION[conCartas.seccion] : (grupo || 'Inicio');
            if (nombre !== grupo) {
                grupo = nombre;
                grid = crear('div', 'indice-grid');
                lista.append(crear('h4', null, nombre), grid);
            }
            const hechas = cartas.filter(c => pegadaDe(c.id)).length;
            const pegables = cartas.filter(c => !pegadaDe(c.id) && variantes(c.id).length).length;
            const b = crear('button', 'indice-item');
            b.type = 'button';
            b.classList.toggle('actual', p === est.pagina);
            b.classList.toggle('completa', cartas.length > 0 && hechas === cartas.length);
            b.appendChild(crear('span', 'indice-pag', paso === 2 ? `Págs. ${p + 1}-${p + 2}` : `Pág. ${p + 1}`));
            b.appendChild(crear('b', null, cartas.length ? `${etiquetaCarta(cartas[0])} – ${etiquetaCarta(cartas[cartas.length - 1])}` : hojas[0].tipo === 'portada' ? 'Portada' : 'Contratapa'));
            const pie = crear('span', 'indice-pie', cartas.length ? `${hechas}/${cartas.length}` : ' ');
            if (pegables) pie.appendChild(crear('span', 'indice-pegar', `${pegables} para pegar`));
            b.appendChild(pie);
            b.addEventListener('click', () => { cerrarIndice(); irA(p); });
            grid.appendChild(b);
        }
        $('#capaIndice').hidden = false;
        const actual = $('.indice-item.actual', lista);
        if (actual) actual.scrollIntoView({ block: 'center' });
    }
    const cerrarIndice = () => { $('#capaIndice').hidden = true; };

    function refrescarHueco(cardId, recien) {
        const viejo = document.querySelector(`#libro .hueco[data-id="${CSS.escape(cardId)}"]`);
        const c = est.porId.get(cardId);
        if (!viejo || !c) return;
        const nuevo = renderHueco(c);
        if (recien) nuevo.classList.add('recien');
        viejo.replaceWith(nuevo);
    }

    // ---------- Ver / pegar una figurita ----------
    function cerrarCapa() {
        const capa = $('#capaCarta');
        // El vuelo de pegar deja la ventana transparente (fill: forwards): si no se cancela, la próxima se abre invisible
        capa.getAnimations({ subtree: true }).forEach(a => a.cancel());
        pausar(capa);
        audioCarta.detener();
        capa.hidden = true;
    }

    function abrirCapaCarta(c, opciones = {}) {
        audioCarta.detener();
        const vars = variantes(c.id).sort((a, b) => est.rango[a.rareza] - est.rango[b.rareza]);
        const enAlbum = est.porId.has(c.id) && !c.fantasma;
        let elegida = opciones.key || pegadaDe(c.id) || ((vars.find(v => v.rareza === c.r) || vars[0] || {}).key) || null;
        let yaAutoAudio = false;
        const capa = $('#capaCarta');
        capa.hidden = false;
        const pintar = () => {
            const f = vars.find(v => v.key === elegida);
            const rz = f ? f.rareza : c.r;
            const pegada = pegadaDe(c.id);
            $('#capaCartaImg').replaceChildren(envolverCarta(c, rz, { rolOrigen: f && f.rolOrigen, noTiene: !f }));
            if (f) reproducir($('#capaCartaImg'));
            const info = $('#capaCartaInfo');
            info.replaceChildren();
            info.appendChild(crear('h3', null, c.n || etiquetaCarta(c)));
            const linea = crear('div', 'rz', `${etiquetaCarta(c)}${esPremio(c) && c.s ? ` · ${c.s}` : ''} · ${nombreRz(rz).toUpperCase()}${f && esExclusiva(f) ? ' · EXCLUSIVA' : ''}`);
            linea.style.setProperty('--c', colorRz(rz));
            info.appendChild(linea);
            if (!f) {
                info.appendChild(crear('p', null, 'Todavía no tienes esta figurita. Sale en los sobres y, a veces, en la tienda del día.'));
            } else {
                const n = disponibles(f);
                info.appendChild(crear('p', null, `Tienes ×${f.cantidad}${pegada === f.key ? ' (1 pegada en el álbum)' : ''}. Libres para cambiar o vender: ${n}.`));
                if (esExclusiva(f)) info.appendChild(crear('p', null, `⭐ Versión EXCLUSIVA${f.rolOrigen ? ` de cuando era ${f.rolOrigen}` : ''}: ya no sale en los sobres.`));
            }
            if (vars.length > 1) {
                const caja = crear('div', 'variantes');
                vars.forEach(v => {
                    const b = crear('button', v.key === elegida ? 'activa' : '', `${nombreRz(v.rareza)}${esExclusiva(v) ? ' · EXCLUSIVA' : ''} ×${v.cantidad}`);
                    b.type = 'button';
                    b.style.setProperty('--c', colorRz(v.rareza));
                    b.addEventListener('click', () => { elegida = v.key; pintar(); });
                    caja.appendChild(b);
                });
                info.appendChild(caja);
            }
            const botones = crear('div', 'capa-botones');
            const tieneAudio = esAudio(c) && /^\d{15,25}$/.test(c.snd || '');
            let bAudio = null;
            if (f && tieneAudio) {
                bAudio = crear('button', 'btn-alb btn-audio-carta');
                bAudio.type = 'button';
                bAudio.append(crear('i', 'fa-solid fa-volume-high'), document.createTextNode(' Reproducir sonido'));
                bAudio.addEventListener('click', () => audioCarta.reproducir(c, bAudio));
                botones.appendChild(bAudio);
            }
            if (f && enAlbum && pegada !== f.key) {
                const b = crear('button', 'btn-alb lleno');
                b.type = 'button';
                b.append(crear('i', 'fa-solid fa-note-sticky'), document.createTextNode(pegada ? ' Pegar esta versión' : ' Pegar en el álbum'));
                b.addEventListener('click', () => pegar(c, f.key, b));
                botones.appendChild(b);
                if (pegada) info.appendChild(crear('p', null, 'La versión que está pegada vuelve a tus figuritas y queda libre para cambiar o vender.'));
            } else if (f && pegada === f.key) {
                if (puedeActualizar(c, f)) {
                    const boxRango = crear('div', 'aviso-rango');
                    boxRango.append(
                        crear('i', 'fa-solid fa-arrows-rotate'),
                        document.createTextNode('Esta figurita pegada cambió de rango a '),
                        crear('b', null, nombreRz(c.r)),
                        document.createTextNode('. Puedes cambiar solo la copia pegada al nuevo rango o mantenerla como EXCLUSIVA.')
                    );
                    info.appendChild(boxRango);
                    const bAct = crear('button', 'btn-alb lleno');
                    bAct.type = 'button';
                    bAct.append(crear('i', 'fa-solid fa-arrows-rotate'), document.createTextNode(` Cambiar a ${nombreRz(c.r)}`));
                    bAct.addEventListener('click', () => actualizarPegada(c, f, bAct));
                    botones.appendChild(bAct);
                } else {
                    botones.appendChild(crear('span', 'tag-pegada', '✔ Pegada en el álbum (no se despega)'));
                }
            } else if (f && !enAlbum) {
                info.appendChild(crear('p', null, 'Esta figurita ya no tiene espacio en el álbum, pero la puedes cambiar o vender.'));
            }
            const cerrar = crear('button', 'btn-alb gris', 'Cerrar');
            cerrar.type = 'button';
            cerrar.addEventListener('click', cerrarCapa);
            botones.appendChild(cerrar);
            info.appendChild(botones);
            if (bAudio && sonido.activo && !yaAutoAudio) {
                yaAutoAudio = true;
                audioCarta.reproducir(c, bAudio, { auto: true });
            }
        };
        pintar();
    }

    async function pegar(c, key, boton) {
        boton.disabled = true;
        const grande = $('#capaCartaImg .carta');
        grande.classList.add('levantada');
        const d = await pedirSeguro('/api/album/pegar', { cardId: c.id, key });
        if (!d.success) {
            grande.classList.remove('levantada');
            boton.disabled = false;
            return aviso(d.message || 'No se pudo pegar.', 'error');
        }
        est.estado = d;
        pintarDatos();
        if (est.vista !== 'album') mostrarVista('album');
        const pag = est.paginaDe.get(c.id);
        if (!paginaVisible(pag)) irA(pag, false);
        const hueco = document.querySelector(`#libro .hueco[data-id="${CSS.escape(c.id)}"]`);
        if (hueco) hueco.scrollIntoView({ block: 'nearest' });
        await volar(grande, hueco);
        sonido.pegar();
        cerrarCapa();
        refrescarHueco(c.id, true);
        aviso('✅ ¡Figurita pegada!', 'ok');
    }

    async function actualizarPegada(c, f, boton) {
        const rep = f.cantidad - 1;
        const extraRep = rep > 0 ? ` Solo cambiará la copia pegada; tus otras ${rep} copia${rep === 1 ? '' : 's'} repetida${rep === 1 ? '' : 's'} seguirán siendo exclusivas.` : '';
        const ok = await ThUI.confirm(
            `¿Cambiar tu figurita pegada ${etiquetaCarta(c)} ${c.n} de ${nombreRz(f.rareza)} (EXCLUSIVA) al nuevo rango ${nombreRz(c.r)}? Esta acción no se puede deshacer.${extraRep}`,
            { okText: `Cambiar a ${nombreRz(c.r)}` }
        );
        if (!ok) return;
        boton.disabled = true;
        const d = await pedirSeguro('/api/album/actualizar-pegada', { cardId: c.id });
        if (!d.success) {
            boton.disabled = false;
            return aviso(d.message || 'No se pudo cambiar el rango.', 'error');
        }
        est.estado = d;
        pintarDatos();
        sonido.pegar();
        refrescarHueco(c.id, true);
        if (est.vista === 'figuritas') pintarFiguritas();
        abrirCapaCarta(c, { key: d.nuevaKey });
        aviso(`✅ ¡Figurita actualizada a ${nombreRz(c.r)}!`, 'ok');
    }

    // La carta grande vuela hasta su espacio en el álbum
    function volar(origen, destino) {
        return new Promise(resolve => {
            if (!destino || sinMovimiento.matches || !origen.animate) return resolve();
            const a = origen.getBoundingClientRect(), b = destino.getBoundingClientRect();
            const clon = origen.cloneNode(true);
            clon.classList.remove('levantada');
            clon.classList.add('volando');
            Object.assign(clon.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, transformOrigin: '0 0' });
            document.body.appendChild(clon);
            origen.style.visibility = 'hidden';
            const capa = $('#capaCarta');
            $('.capa-caja', capa).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
            capa.animate([{ background: 'rgba(0,0,0,.82)' }, { background: 'rgba(0,0,0,0)' }], { duration: 700, fill: 'forwards' });
            const dx = b.left - a.left, dy = b.top - a.top, s = b.width / a.width;
            const listo = () => { clon.remove(); resolve(); };
            const anim = clon.animate([
                { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
                { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) scale(${((1 + s) / 2 + 0.06).toFixed(3)}) rotate(-7deg)`, offset: 0.5 },
                { transform: `translate(${dx}px, ${dy}px) scale(${s.toFixed(3)}) rotate(0deg)` }
            ], { duration: 760, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
            anim.onfinish = listo;
            setTimeout(listo, 1500); // por si la animación no avisa (pestaña en segundo plano)
        });
    }

    // ---------- Figuritas y tienda ----------
    // Lo que dice el Cerdo según la hora y el día del jugador (como el saludo de desafio.html)
    function saludoCerdo(fecha = new Date()) {
        const h = fecha.getHours(), finde = fecha.getDay() % 6 === 0;
        if (h < 5) return 'Me despertaste... más te vale comprar algo';
        if (h < 8) return '¿Madrugando? Hazlo rápido';
        if (h < 12) return 'Buenos días, ¿Qué quieres de mí?';
        if (h < 20) return finde ? 'Préstame torocoins, necesito pal barro' : 'Buenas tardes joven, compre o venda';
        return '¿Viste al toro? Aún estoy caliente...';
    }

    function pintarTienda() {
        $('#cerdoDice').textContent = saludoCerdo();
        if ($('#tiendaVender').classList.contains('active')) pintarVenta();
        const cont = $('#ofertas');
        cont.replaceChildren();
        const t = est.tienda;
        const badge = $('#tiendaDescuento');
        if (badge) {
            const desc = t && Number(t.descuento) > 0 ? Number(t.descuento) : 0;
            badge.hidden = !desc;
            if (desc) badge.replaceChildren(crear('i', 'fa-solid fa-tag'), document.createTextNode(` Domingo −${desc}%`));
        }
        if (!t || !t.ofertas || !t.ofertas.length) { cont.appendChild(crear('div', 'vacio', 'La tienda no está disponible ahora.')); return; }
        const comprada = est.estado.tiendaComprada;
        for (const o of t.ofertas) {
            const c = est.porId.get(o.cardId);
            if (!c) continue;
            const box = crear('div', 'oferta');
            const carta = envolverCarta(c, o.rareza);
            const rz = crear('span', 'oferta-rz', nombreRz(o.rareza).toUpperCase());
            rz.style.setProperty('--c', colorRz(o.rareza));
            const b = crear('button', 'btn-alb lleno');
            b.type = 'button';
            if (comprada === o.key) { b.textContent = '✔ Comprada'; b.disabled = true; }
            else if (comprada) { b.textContent = 'Ya compraste hoy'; b.disabled = true; }
            else {
                b.append(crear('i', 'fa-solid fa-coins'));
                if (o.descuento > 0 && o.precioBase > o.precio) b.append(crear('s', 'precio-antes', fmt(o.precioBase)));
                b.append(document.createTextNode(` ${fmt(o.precio)}`));
                b.addEventListener('click', () => comprarOferta(o, c, b));
            }
            box.append(carta, rz, b);
            cont.appendChild(box);
        }
    }

    async function comprarOferta(o, c, boton) {
        if (est.estado.torocoins < o.precio) return aviso(`No te alcanza: esta figurita cuesta ${fmt(o.precio)} ToroCoins.`, 'error');
        const extra = o.descuento > 0 ? ` (${o.descuento}% de descuento de domingo)` : '';
        const ok = await ThUI.confirm(`¿Comprar ${etiquetaCarta(c)} ${c.n} (${nombreRz(o.rareza)}) por ${fmt(o.precio)} ToroCoins${extra}? Solo puedes comprar una por día.`, { okText: 'Comprar' });
        if (!ok) return;
        boton.disabled = true;
        const d = await pedirSeguro('/api/album/tienda/comprar', { slot: o.slot });
        if (!d.success) { boton.disabled = false; return aviso(d.message || 'No se pudo comprar.', 'error'); }
        est.estado = d;
        refrescarVista();
        aviso('✅ ¡Compraste la figurita del día!', 'ok');
    }

    // Vender: repetidas de una calidad más ToroCoins por una de la siguiente. Las reglas (est.cat.canjes) y el azar viven en bot.js
    const venta = { de: '', keys: [], mostrar: 24 };
    const sobran = key => { const f = figuritas().find(x => x.key === key); return f ? repetidas(f) : 0; };
    const enMesa = key => venta.keys.filter(k => k === key).length;
    const vendibles = rz => figuritas().filter(f => f.rareza === rz && repetidas(f) > 0).sort(ordenFigu);

    function pintarVenta() {
        const canjes = est.cat.canjes || [];
        // Un backend anterior no manda los canjes
        if (!canjes.length) return $('#venta').replaceChildren(crear('div', 'vacio', 'El Cerdo todavía no compra figuritas. Vuelve en un rato.'));
        const cuantas = rz => vendibles(rz).reduce((n, f) => n + repetidas(f), 0);
        if (!venta.de) venta.de = (canjes.find(c => cuantas(c.de) >= est.cat.porCanje) || canjes[0]).de;
        venta.keys = venta.keys.filter((k, i, todas) => todas.slice(0, i).filter(x => x === k).length < sobran(k));
        $('#venta').style.setProperty('--c', colorRz(venta.de));
        $('#canjes').replaceChildren(...canjes.map(c => {
            const b = crear('button', c.de === venta.de ? 'activa' : '', nombreRz(c.de));
            b.type = 'button';
            b.setAttribute('aria-pressed', String(c.de === venta.de));
            b.style.setProperty('--c', colorRz(c.de));
            b.appendChild(crear('b', null, fmt(cuantas(c.de))));
            b.addEventListener('click', () => { Object.assign(venta, { de: c.de, keys: [], mostrar: 24 }); pintarVenta(); });
            return b;
        }));
        const lista = vendibles(venta.de);
        $('#gridVenta').replaceChildren(...lista.slice(0, venta.mostrar).map(f => {
            const b = crear('button', 'venta-carta');
            b.type = 'button';
            b.dataset.key = f.key;
            b.append(envolverCarta(cartaDe(f), f.rareza, { rolOrigen: f.rolOrigen }), crear('span'));
            b.addEventListener('click', () => { if (venta.keys.length < est.cat.porCanje) { venta.keys.push(f.key); pintarMesa(); } });
            return b;
        }));
        if (!lista.length) $('#gridVenta').replaceChildren(crear('div', 'vacio', 'No tienes repetidas de esta calidad.'));
        $('#masVenta').hidden = lista.length <= venta.mostrar;
        pintarMesa();
    }

    // Lo que cambia al poner o sacar una figurita: los espacios, el botón y cuántas quedan
    function pintarMesa() {
        const canje = est.cat.canjes.find(c => c.de === venta.de), n = est.cat.porCanje, llena = venta.keys.length === n;
        const huecos = Array.from({ length: n }, (_, i) => {
            const f = figuritas().find(x => x.key === venta.keys[i]);
            if (!f) { const h = crear('div', 'mesa-hueco'); h.appendChild(crear('i', 'fa-solid fa-plus')); return h; }
            const c = cartaDe(f), h = crear('button', 'mesa-hueco');
            h.type = 'button';
            h.title = `Quitar ${c.n}`;
            h.appendChild(envolverCarta(c, f.rareza, { rolOrigen: f.rolOrigen }));
            h.addEventListener('click', () => { venta.keys.splice(i, 1); pintarMesa(); });
            return h;
        });
        const premio = crear('div', 'mesa-premio'), dorso = crear('div', 'reveal-dorso'), logo = crear('img');
        logo.src = 'logo_torohax.png'; logo.alt = `Una figurita ${nombreRz(canje.a)} al azar`;
        premio.style.setProperty('--c', colorRz(canje.a));
        dorso.appendChild(logo);
        premio.appendChild(dorso);
        $('#mesa').replaceChildren(...huecos, crear('i', 'fa-solid fa-arrow-right mesa-flecha'), premio);
        $('#ventaTxt').textContent = `${n} repetidas de calidad ${nombreRz(canje.de)} y ${fmt(canje.precio)} ToroCoins por 1 ${nombreRz(canje.a)} al azar${canje.a === canje.de ? ', distinta a las que entregas' : ''}.`;
        const b = $('#btnVender');
        b.disabled = !llena;
        b.replaceChildren(crear('i', 'fa-solid fa-coins'), llena ? `Cambiar por ${fmt(canje.precio)}` : `Elige ${n - venta.keys.length} más`);
        document.querySelectorAll('#gridVenta .venta-carta').forEach(x => {
            const quedan = sobran(x.dataset.key) - enMesa(x.dataset.key);
            x.disabled = llena || quedan < 1;
            x.lastChild.textContent = `Te sobran ${quedan}`;
        });
    }

    async function vender() {
        const canje = est.cat.canjes.find(c => c.de === venta.de), cartas = venta.keys.slice();
        if (est.estado.torocoins < canje.precio) return aviso(`No te alcanza: este cambio cuesta ${fmt(canje.precio)} ToroCoins.`, 'error');
        const ok = await ThUI.confirm(`¿Entregar ${cartas.length} figuritas (${nombreRz(canje.de)}) y ${fmt(canje.precio)} ToroCoins por 1 ${nombreRz(canje.a)} al azar? No se puede deshacer.`, { okText: 'Cambiar' });
        if (!ok) return;
        $('#btnVender').disabled = true;
        const d = await pedirSeguro('/api/album/tienda/vender', { cartas });
        if (!d.success) { pintarMesa(); return aviso(d.message || 'No se pudo hacer el cambio.', 'error'); }
        est.estado = d;
        venta.keys = [];
        pintarDatos();
        $('#sobreGrande').hidden = true;
        $('#revealFila').replaceChildren();
        $('#capaApertura').hidden = false;
        mostrarReveal([d.recibida], false, true);
    }

    function pintarFiguritas() {
        pintarTienda();
        const f = figuritas();
        const grupos = {
            pegar: f.filter(x => est.porId.has(x.cardId) && !pegadaDe(x.cardId)),
            repetidas: f.filter(x => repetidas(x) > 0),
            exclusivas: f.filter(esExclusiva),
            todas: f
        };
        document.querySelectorAll('#chips button').forEach(b => {
            b.classList.toggle('activa', b.dataset.filtro === est.filtro);
            b.querySelector('b').textContent = grupos[b.dataset.filtro].length;
        });
        const lista = grupos[est.filtro].slice().sort(ordenFigu);
        const grid = $('#gridFigus');
        grid.replaceChildren();
        if (!lista.length) {
            const textos = { pegar: 'No tienes figuritas nuevas para pegar. ¡Abre un sobre!', repetidas: 'No tienes repetidas.', exclusivas: 'No tienes figuritas exclusivas.', todas: 'Todavía no tienes figuritas. Compra tu primer sobre en la sección Sobres.' };
            grid.appendChild(crear('div', 'vacio', textos[est.filtro]));
        }
        lista.slice(0, est.mostrar).forEach(x => grid.appendChild(renderFigu(x)));
        $('#masFigus').hidden = lista.length <= est.mostrar;
    }

    function renderFigu(f) {
        const c = cartaDe(f);
        const box = crear('div', 'figu');
        const carta = envolverCarta(c, f.rareza, { rolOrigen: f.rolOrigen, cantidad: est.filtro === 'repetidas' ? repetidas(f) : f.cantidad });
        carta.addEventListener('click', () => abrirCapaCarta(c, { key: f.key }));
        const pie = crear('div', 'figu-pie');
        const rz = crear('span', 'rz', nombreRz(f.rareza));
        rz.style.setProperty('--c', colorRz(f.rareza));
        pie.appendChild(rz);
        const pegada = pegadaDe(f.cardId);
        if (pegada === f.key) pie.appendChild(crear('span', 'tag-pegada', '✔ Pegada'));
        else if (est.porId.has(f.cardId)) {
            const b = crear('button', 'btn-alb', pegada ? 'Pegar esta' : 'Pegar');
            b.type = 'button';
            b.addEventListener('click', () => abrirCapaCarta(c, { key: f.key }));
            pie.appendChild(b);
        }
        box.append(carta, pie);
        return box;
    }

    function hhmmss(ms) {
        const s = Math.max(0, Math.floor(ms / 1000));
        return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
    }
    let recargandoTienda = false;
    function tictac() {
        if (!est.tienda) return;
        const resta = new Date(est.tienda.expiraEn).getTime() - (Date.now() + est.desfase);
        $('#tiendaReloj').textContent = hhmmss(resta);
        if (resta > 0 || recargandoTienda) return;
        // Cambió el día en Chile: tienda nueva (y la compra del día se libera)
        recargandoTienda = true;
        const anterior = est.tienda.rotacionId;
        setTimeout(async () => {
            const [t, e] = await Promise.all([fetch(`${API}/api/album/tienda`).then(r => r.json()).catch(() => null), pedirSeguro(rutaEstado())]);
            if (t && t.success && t.rotacionId !== anterior) { ponerTienda(t); if (e.success) est.estado = e; refrescarVista(); }
            setTimeout(() => { recargandoTienda = false; }, t && t.rotacionId !== anterior ? 0 : 30000);
        }, 1500);
    }

    // ---------- Sobres ----------
    // ---------- Sobres gratis: bienvenida, domingo y códigos ----------
    function pintarRegalos() {
        const g = est.estado.regalos;
        $('#cajaRegalos').hidden = !g;
        if (!g) return;
        const lista = $('#listaRegalos');
        lista.replaceChildren();
        const fila = (icono, titulo, texto, tipo) => {
            const f = crear('div', `regalo${tipo ? ' listo' : ''}`);
            const txt = crear('div', 'regalo-txt');
            const linea = crear('span', null, texto);
            txt.append(crear('b', null, titulo), linea);
            f.append(crear('i', `fa-solid ${icono}`), txt);
            if (tipo) {
                const b = crear('button', 'btn-alb lleno', 'Reclamar');
                b.type = 'button';
                b.addEventListener('click', () => reclamarRegalo(tipo, b));
                f.appendChild(b);
            }
            lista.appendChild(f);
            return linea;
        };
        if (g.inicial) fila('fa-gift', 'Sobre de bienvenida', 'Tu primer sobre es gratis.', 'inicial');
        if (g.domingo) fila('fa-calendar-day', 'Sobre del domingo', 'Desaparece en ', 'domingo').appendChild(crear('b', 'regalo-reloj', '--:--:--'));
        else fila('fa-calendar-day', 'Sobre del domingo', g.esDomingo ? 'Ya reclamaste el de hoy. Vuelve el próximo domingo.' : 'Cada domingo hay uno gratis. Reclámalo ese mismo día o se pierde.');
        // VIP: uno al día y uno cromático los domingos (esVip no viene con un backend anterior: no se muestra nada)
        if (g.esVip === true) {
            if (g.vip) fila('fa-crown', 'Sobre VIP de hoy', 'Desaparece en ', 'vip').appendChild(crear('b', 'regalo-reloj', '--:--:--'));
            else fila('fa-crown', 'Sobre VIP de hoy', 'Ya reclamaste el de hoy. Mañana hay otro.');
            if (g.vipCromatico) fila('fa-wand-magic-sparkles', 'Sobre cromático VIP', 'Desaparece en ', 'vipCromatico').appendChild(crear('b', 'regalo-reloj', '--:--:--'));
            else fila('fa-wand-magic-sparkles', 'Sobre cromático VIP', g.esDomingo ? 'Ya reclamaste el de hoy. Vuelve el próximo domingo.' : 'Cada domingo hay uno para los VIP.');
        } else if (g.esVip === false) fila('fa-crown', 'Sobres VIP', 'Los VIP reciben un sobre gratis cada día y uno cromático cada domingo.');
        tictacRegalo();
    }

    // Cuenta regresiva de los sobres del día (domingo y VIP); al terminar el día se pierden y se vuelve a pedir el estado
    let recargandoRegalos = false;
    function tictacRegalo() {
        const g = est.estado && est.estado.regalos;
        if (!g || !(g.domingo || g.vip || g.vipCromatico)) return;
        const resta = new Date(g.expira).getTime() - (Date.now() + est.desfase);
        document.querySelectorAll('#listaRegalos .regalo-reloj').forEach(r => { r.textContent = hhmmss(resta); });
        if (resta > 0 || recargandoRegalos) return;
        recargandoRegalos = true;
        setTimeout(async () => {
            const e = await pedirSeguro(rutaEstado());
            if (e.success) { est.estado = e; refrescarVista(); }
            recargandoRegalos = false;
        }, 1500);
    }

    async function reclamarRegalo(tipo, boton) {
        boton.disabled = true;
        const d = await pedirSeguro('/api/album/regalos/reclamar', { tipo });
        if (!d.success) { boton.disabled = false; return aviso(d.message || 'No se pudo reclamar el sobre.', 'error'); }
        est.estado = d;
        pintarDatos();
        pintarSobres();
        sonido.brillo('epica');
        aviso(tipo === 'vipCromatico' ? '🌈 ¡Sobre cromático gratis! Ya lo puedes abrir.' : '🎁 ¡Sobre gratis! Ya lo puedes abrir.', 'ok');
    }

    // El código no se guarda en ninguna parte: se manda y el backend lo revisa
    async function canjearCodigo(e) {
        e.preventDefault();
        const input = $('#txtCodigo'), boton = $('#formCanje [type=submit]');
        const codigo = input.value.trim();
        if (!codigo) return aviso('Escribe un código.', 'error');
        boton.disabled = true;
        const d = await pedirSeguro('/api/album/canjear', { codigo });
        boton.disabled = false;
        if (!d.success) return aviso(d.message || 'No se pudo canjear el código.', 'error');
        input.value = '';
        est.estado = d;
        pintarDatos();
        pintarSobres();
        sonido.brillo('mitica');
        // El nombre de un equipo da la figurita de su escudo en vez de sobres
        if (d.mensaje) aviso(d.mensaje, 'ok');
        else if (d.figurita) aviso(`🛡️ ¡Recibiste la figurita del escudo de ${d.figurita.nombre} (${d.figurita.cardId})! Pégala en el álbum.`, 'ok');
        else aviso(`🎁 ¡Código canjeado! Recibiste ${d.recibidos === 1 ? 'un sobre' : `${fmt(d.recibidos)} sobres`}.`, 'ok');
    }

    function pintarSobres() {
        pintarRegalos();
        const cat = est.cat;
        $('#sobreTexto').textContent = `${cat.porSobre} FIGURITAS`;
        $('#cantSobres').textContent = est.cant;
        $('#precioSobres').textContent = fmt(est.cant * cat.precioSobre);
        $('#menosSobres').disabled = est.cant <= 1;
        $('#masSobres').disabled = est.cant >= cat.maxSobres;
        $('#numPendientes').textContent = fmt(est.estado.sobresSinAbrir);
        $('#btnAbrirSobre').disabled = est.estado.sobresSinAbrir < 1;
        // Los cromáticos salen dos veces: en su pestaña de Comprar sobres y en Sobres sin abrir
        document.querySelectorAll('.num-cromaticos').forEach(n => { n.textContent = fmt(est.estado.sobresCromaticos); });
        document.querySelectorAll('.btn-abrir-cromatico').forEach(b => { b.disabled = !(est.estado.sobresCromaticos > 0); });
        const tabla = $('#tablaProb');
        if (!tabla.children.length) {
            for (const r of rarezasEnOrden()) {
                const tr = crear('tr');
                const td = crear('td');
                const nom = crear('span', 'rz', r.nombre);
                nom.style.setProperty('--c', r.color);
                td.appendChild(nom);
                tr.append(td, crear('td', null, textoProb(r)));
                tabla.appendChild(tr);
            }
        }
    }

    async function comprarSobres(boton) {
        const n = est.cant, total = n * est.cat.precioSobre;
        if (est.estado.torocoins < total) return aviso(`No te alcanza: ${n > 1 ? `${n} sobres cuestan` : 'un sobre cuesta'} ${fmt(total)} ToroCoins.`, 'error');
        const ok = await ThUI.confirm(`¿Comprar ${n} sobre${n > 1 ? 's' : ''} por ${fmt(total)} ToroCoins?`, { okText: 'Comprar' });
        if (!ok) return;
        boton.disabled = true;
        const d = await pedirSeguro('/api/album/sobres/comprar', { cantidad: n });
        boton.disabled = false;
        if (!d.success) return aviso(d.message || 'No se pudo comprar.', 'error');
        est.estado = d;
        pintarDatos();
        pintarSobres();
        aviso(`📦 ¡Listo! Tienes ${d.sobresSinAbrir} sobre${d.sobresSinAbrir === 1 ? '' : 's'} sin abrir.`, 'ok');
    }

    function chispas(el, n) {
        for (let i = 0; i < n; i++) {
            const s = crear('span', 'chispa');
            const ang = Math.random() * Math.PI * 2, dist = 60 + Math.random() * 110;
            s.style.setProperty('--dx', `${(Math.cos(ang) * dist).toFixed(0)}px`);
            s.style.setProperty('--dy', `${(Math.sin(ang) * dist).toFixed(0)}px`);
            s.style.animationDelay = `${(Math.random() * 0.15).toFixed(2)}s`;
            el.appendChild(s);
            setTimeout(() => s.remove(), 1400);
        }
    }

    function cerrarApertura() {
        if (est.abriendo) return;
        pausar($('#capaApertura'));
        $('#capaApertura').hidden = true;
        refrescarVista();
    }

    // tipo 'cromatico': el sobre de 3 cromáticas (se gana en los desafíos de El Toro)
    async function abrirSobre(tipo) {
        const cromatico = tipo === 'cromatico';
        const quedan = () => (cromatico ? est.estado.sobresCromaticos || 0 : est.estado.sobresSinAbrir);
        if (est.abriendo || quedan() < 1) return;
        est.abriendo = true;
        const capa = $('#capaApertura');
        const sobre = $('#sobreGrande');
        const fila = $('#revealFila');
        const txt = $('#aperturaTxt');
        const botones = $('#aperturaBotones');
        capa.hidden = false;
        sobre.hidden = false;
        const clase = cromatico ? 'sobre cromatico' : 'sobre';
        sobre.className = `${clase} esperando`;
        $('#sobreGrandeTxt').textContent = cromatico ? 'CROMÁTICO' : 'TOROHAX';
        fila.hidden = true;
        fila.replaceChildren();
        botones.replaceChildren();
        txt.textContent = 'Preparando tu sobre...';
        const d = await pedirSeguro('/api/album/sobres/abrir', cromatico ? { tipo: 'cromatico' } : {});
        if (!d.success) {
            est.abriendo = false;
            capa.hidden = true;
            return aviso(d.message || 'No se pudo abrir el sobre.', 'error');
        }
        est.estado = d;
        pintarDatos();
        sobre.className = `${clase} listo`;
        txt.textContent = 'Toca el sobre para abrirlo';
        await new Promise(res => sobre.addEventListener('click', res, { once: true }));
        sonido.rasgar();
        sobre.className = `${clase} rasgando`;
        txt.textContent = '';
        await esperar(sinMovimiento.matches ? 0 : 650);
        sobre.hidden = true;
        est.abriendo = false;
        mostrarReveal(d.abiertas || [], cromatico);
    }

    // Las figuritas boca abajo (4, o 5 si salió una cromática; 3 en el sobre cromático): la más rara queda al final
    // deVenta: la única que dio el Cerdo en la tienda
    function mostrarReveal(abiertas, cromatico, deVenta) {
        const fila = $('#revealFila');
        const txt = $('#aperturaTxt');
        const botones = $('#aperturaBotones');
        fila.hidden = false;
        fila.classList.toggle('cinco', abiertas.length === 5);
        fila.classList.toggle('tres', abiertas.length === 3);
        fila.classList.toggle('una', abiertas.length === 1);
        const orden = abiertas.slice().sort((a, b) => est.rango[b.rareza] - est.rango[a.rareza]);
        const cartas = orden.map((a, i) => {
            const c = est.porId.get(a.cardId) || cartaFantasma(a);
            const r = crear('div', `reveal fx-${a.rareza}`);
            r.style.animationDelay = `${i * 0.12}s`;
            r.style.setProperty('--c', colorRz(a.rareza));
            const dentro = crear('div', 'reveal-in');
            const dorso = crear('div', 'reveal-dorso');
            const logo = crear('img'); logo.src = 'logo_torohax.png'; logo.alt = '';
            dorso.appendChild(logo);
            const frente = crear('div', 'reveal-frente');
            frente.appendChild(envolverCarta(c, a.rareza));
            dentro.append(dorso, frente);
            r.append(dentro, crear('span', `etiqueta ${a.nueva ? 'nueva' : 'repetida'}`, a.nueva ? 'NUEVA' : 'REPETIDA'), crear('div', 'nombre-rz', nombreRz(a.rareza).toUpperCase()));
            r.addEventListener('click', () => girarReveal(r, a));
            fila.appendChild(r);
            return r;
        });
        txt.textContent = abiertas.length === 1 ? 'Toca la figurita para darla vuelta' : 'Toca cada figurita para darla vuelta';
        const todas = crear('button', 'btn-alb', 'Revelar todas');
        todas.type = 'button';
        todas.addEventListener('click', async () => {
            todas.disabled = true;
            for (const r of cartas) if (!r.classList.contains('girada')) { r.click(); await esperar(450); }
        });
        botones.replaceChildren(...(abiertas.length === 1 ? [] : [todas]));

        function girarReveal(r, a) {
            if (r.classList.contains('girada')) return;
            r.classList.add('girada');
            sonido.voltear();
            reproducir(r);
            const fuerza = { cromatica: 46, legendaria: 46, mitica: 32, epica: 22, super_rara: 12 }[a.rareza];
            if (fuerza) setTimeout(() => { chispas(r, fuerza); sonido.brillo(a.rareza); }, 380);
            if (a.rareza === 'legendaria' || a.rareza === 'mitica' || a.rareza === 'cromatica') setTimeout(() => {
                const fl = crear('div', 'destello');
                document.body.appendChild(fl);
                setTimeout(() => fl.remove(), 1000);
            }, 380);
            if (cartas.every(x => x.classList.contains('girada'))) setTimeout(final, 700);
        }
        function final() {
            txt.textContent = abiertas.some(a => a.nueva) ? (abiertas.length === 1 ? '¡Pégala en tu álbum!' : '¡Pégalas en tu álbum!') : 'Puedes cambiar las repetidas en Discord con /intercambio.';
            botones.replaceChildren();
            const quedan = cromatico ? est.estado.sobresCromaticos || 0 : est.estado.sobresSinAbrir;
            if (quedan > 0 && !deVenta) {
                const otro = crear('button', 'btn-alb lleno', `Abrir otro (${quedan})`);
                otro.type = 'button';
                otro.addEventListener('click', () => abrirSobre(cromatico ? 'cromatico' : ''));
                botones.appendChild(otro);
            }
            const ir = crear('button', 'btn-alb', 'Ir al álbum');
            ir.type = 'button';
            ir.addEventListener('click', () => { est.vista = 'album'; cerrarApertura(); });
            const cerrar = crear('button', 'btn-alb gris', 'Cerrar');
            cerrar.type = 'button';
            cerrar.addEventListener('click', cerrarApertura);
            botones.append(ir, cerrar);
        }
    }

    // ---------- Eventos ----------
    function conectar() {
        document.querySelectorAll('.alb-nav button').forEach(b => b.addEventListener('click', () => mostrarVista(b.dataset.vista)));
        document.querySelectorAll('#libroSecciones button').forEach(b => b.addEventListener('click', () => {
            const destino = b.dataset.ir === 'portada' ? 0 : est.inicio[b.dataset.ir];
            if (destino !== undefined) irA(destino);
        }));
        $('#pagAnterior').addEventListener('click', () => irA(est.pagina - (doble() ? 2 : 1)));
        $('#pagSiguiente').addEventListener('click', () => irA(est.pagina + (doble() ? 2 : 1)));
        $('#libroBuscar').addEventListener('submit', e => { e.preventDefault(); buscarCarta($('#libroBuscarTxt').value); });
        document.querySelectorAll('#chips button').forEach(b => b.addEventListener('click', () => { est.filtro = b.dataset.filtro; est.mostrar = 48; pintarFiguritas(); }));
        $('#masFigus button').addEventListener('click', () => { est.mostrar += 48; pintarFiguritas(); });
        $('#menosSobres').addEventListener('click', () => { est.cant = Math.max(1, est.cant - 1); pintarSobres(); });
        $('#masSobres').addEventListener('click', () => { est.cant = Math.min(est.cat.maxSobres, est.cant + 1); pintarSobres(); });
        $('#btnComprarSobres').addEventListener('click', e => comprarSobres(e.currentTarget));
        $('#btnAbrirSobre').addEventListener('click', () => abrirSobre());
        document.querySelectorAll('.btn-abrir-cromatico').forEach(b => b.addEventListener('click', () => abrirSobre('cromatico')));
        document.querySelectorAll('.tabs').forEach(grupo => {
            const tabs = [...grupo.querySelectorAll('.tab')];
            tabs.forEach(t => t.addEventListener('click', () => tabs.forEach(x => {
                x.classList.toggle('active', x === t);
                x.setAttribute('aria-selected', x === t);
                $(`#${x.getAttribute('aria-controls')}`).classList.toggle('active', x === t);
            })));
        });
        $('[aria-controls=tiendaVender]').addEventListener('click', pintarVenta);
        $('#btnVender').addEventListener('click', vender);
        $('#masVenta button').addEventListener('click', () => { venta.mostrar += 24; pintarVenta(); });
        $('#formCanje').addEventListener('submit', canjearCodigo);
        const ayuda = $('#ayudaCanje');
        const cerrarAyuda = () => { ayuda.style.display = ''; $('#btnAyudaCanje').focus(); };
        $('#btnAyudaCanje').addEventListener('click', () => { ayuda.style.display = 'flex'; ayuda.querySelector('.modal-btn').focus(); });
        ayuda.addEventListener('click', e => { if (e.target === ayuda || e.target.closest('[data-cerrar]')) cerrarAyuda(); });

        $('#btnPorPegar').addEventListener('click', irAPorPegar);
        $('#btnIndice').addEventListener('click', abrirIndice);
        $('#btnSonido').addEventListener('click', () => { if (!sonido.alternar()) audioCarta.detener(); pintarSonido(); });
        document.addEventListener('pointerdown', () => sonido.despertar(), { passive: true });

        const capa = $('#capaCarta');
        const indice = $('#capaIndice');
        capa.addEventListener('click', e => { if (e.target === capa || e.target.closest('[data-cerrar]')) cerrarCapa(); });
        indice.addEventListener('click', e => { if (e.target === indice || e.target.closest('[data-cerrar]')) cerrarIndice(); });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                if (ayuda.style.display) return cerrarAyuda();
                if (!$('#capaApertura').hidden) return cerrarApertura();
                if (!capa.hidden) return cerrarCapa();
                if (!indice.hidden) return cerrarIndice();
            }
            if (est.vista !== 'album' || !capa.hidden || !indice.hidden || !$('#capaApertura').hidden || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
            if (e.key === 'ArrowRight') irA(est.pagina + (doble() ? 2 : 1));
            if (e.key === 'ArrowLeft') irA(est.pagina - (doble() ? 2 : 1));
        });

        // Deslizar para pasar la hoja (celular)
        const libro = $('#libro');
        let inicioX = null;
        libro.addEventListener('pointerdown', e => { inicioX = e.clientX; });
        libro.addEventListener('pointerup', e => {
            if (inicioX == null) return;
            const dx = e.clientX - inicioX;
            inicioX = null;
            if (Math.abs(dx) > 60) irA(est.pagina + (dx < 0 ? 1 : -1) * (doble() ? 2 : 1));
        });
        anchoDoble.addEventListener('change', () => { if (est.vista === 'album') pintarLibro(); });
        setInterval(() => { tictac(); tictacRegalo(); }, 1000);
    }

    function usarCatalogo(cat, videos) {
        est.cat = cat;
        est.videos = videos && videos.success && videos.videos && typeof videos.videos === 'object' ? videos.videos : {};
        est.fotos = (videos && videos.vitrina) || {};
        cat.rarezas.forEach((r, i) => { est.rarezas[r.id] = r; est.rango[r.id] = i; });
        cat.cartas.forEach((c, i) => { est.porId.set(c.id, c); est.orden.set(c.id, i); });
    }

    async function iniciar() {
        const cargando = $('#albCargando');
        try {
            const [cat, estado, tienda, videos] = await Promise.all([
                cargarCatalogo(),
                pedir(rutaEstado()),
                fetch(`${API}/api/album/tienda`).then(r => r.json()).catch(() => null),
                // Sin la ruta (backend anterior) o si falla: las cromáticas se ven sin video
                fetch(`${API}/api/album/cromaticas`).then(r => r.json()).catch(() => null)
            ]);
            if (!estado.success) throw new Error(estado.message || 'No se pudo cargar tu álbum.');
            usarCatalogo(cat, videos);
            const deSeccion = sec => cat.cartas.filter(c => seccionDe(c) === sec);
            Object.assign(est, { premios: deSeccion('premios'), vitrina: deSeccion('vitrina'), especiales: deSeccion('especiales'), jugadores: deSeccion('jugadores'),
                toromundial: deSeccion('toromundial'), cromaticas: deSeccion('toromatch'), stickers: deSeccion('stickers'), audios: deSeccion('audios') });
            document.querySelectorAll('#libroSecciones [data-ir]').forEach(b => {
                if (b.dataset.ir !== 'portada') b.hidden = !cat.cartas.some(c => seccionDe(c) === b.dataset.ir);
            });
            est.estado = estado;
            ponerTienda(tienda);
            await cargarPlantillas();
            armarPaginas();
            cargando.remove();
            $('#albMenu').hidden = false;
            conectar();
            pintarSonido();
            pintarDatos();
            const inicial = location.hash.slice(1);
            mostrarVista(['album', 'figuritas', 'sobres'].includes(inicial) ? inicial : 'album');
            if (hayRegalo()) aviso('🎁 Tienes un sobre gratis para reclamar en Sobres.', 'ok');
        } catch (e) {
            if (e.message === 'sesión') return;
            console.error(e);
            cargando.replaceChildren(crear('div', null, `❌ ${e.message && e.message.length < 140 ? e.message : 'No se pudo cargar el álbum.'}`));
            const reintentar = crear('button', 'btn-alb', 'Reintentar');
            reintentar.addEventListener('click', () => location.reload());
            cargando.appendChild(reintentar);
        }
    }

    // duelo.html dibuja las cartas con este mismo código: con data-solo-cartas en su <script> no se arma el álbum (necesita #albDefs)
    if (document.currentScript && 'soloCartas' in document.currentScript.dataset) {
        window.ToroCartas = {
            async preparar() {
                const [cat, videos] = await Promise.all([cargarCatalogo(), fetch(`${API}/api/album/cromaticas`).then(r => r.json()).catch(() => null)]);
                usarCatalogo(cat, videos);
                await cargarPlantillas();
            },
            // La figurita como en el álbum (con su sello EXCLUSIVA si su rareza ya no es la del catálogo)
            carta: (cardId, rareza) => envolverCarta(cartaDe({ cardId, rareza }), rareza),
            nombre: cardId => (est.porId.get(cardId) || {}).n || `#${cardId}`,
            nombreRz, colorRz, reproducir
        };
        return;
    }
    iniciar();
})();

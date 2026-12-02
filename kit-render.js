/* =========================================================
   TOROHAX · RENDER DE CAMISETAS PERSONALIZADAS
   Una sola implementación para el motor del juego (preload.js la inyecta en game.html)
   y para el Taller del Owner (index.html). Formato de datos: CLAUDE.md 4.6.

   Espacio de dibujo: la textura de jugador de HaxBall, 64×64 px con el centro en (32,32)
   y radio 32. Las coordenadas x/y de las capas son relativas a ese centro.
   ========================================================= */
(function (raiz) {
    'use strict';

    const FUENTES = {
        clasica:   { nombre: 'Clásica HaxBall', css: "'Arial Black','Arial Bold',Gadget,sans-serif", peso: '900', ajuste: 1 },
        deportiva: { nombre: 'Deportiva', css: "'Bebas Neue',Impact,sans-serif", peso: '400', ajuste: 1.2 },
        arcade:    { nombre: 'Arcade', css: "'Press Start 2P',monospace", peso: '400', ajuste: 0.6 },
        bold:      { nombre: 'Bold', css: "Impact,'Arial Black',sans-serif", peso: '400', ajuste: 1 },
        serif:     { nombre: 'Serif', css: "Georgia,'Times New Roman',serif", peso: '700', ajuste: 1 },
        mono:      { nombre: 'Monoespaciada', css: "'Courier New',Consolas,monospace", peso: '700', ajuste: 1 },
        college:   { nombre: 'College', css: "Graduate,Rockwell,serif", peso: '400', ajuste: 0.9 },
        redonda:   { nombre: 'Redonda', css: "'Russo One','Arial Black',sans-serif", peso: '400', ajuste: 0.95 }
    };
    // Solo hojas de estilo y archivos de fuente (nada ejecutable)
    const URL_FUENTES = 'https://fonts.googleapis.com/css2?family=Anton&family=Bebas+Neue&family=Graduate&family=Press+Start+2P&family=Russo+One&display=swap';

    // Cualquier familia de Google Fonts por su nombre (va a una URL y a CSS: solo letras, números y espacios)
    const FUENTE_GOOGLE = /^[A-Za-z0-9][A-Za-z0-9 ]{0,39}$/;
    // Fuente de un equipo: fuentes/<equipo>.(woff2|woff|ttf|otf) del programa, por su clave (claveEscudo del nombre del archivo)
    const CLAVE_FUENTE = /^[a-z0-9]{1,40}$/;

    const FORMAS = {
        rectangulo: 'Rectángulo', franja_diagonal: 'Franja diagonal', franja: 'Franja', cruz: 'Cruz', estrella: 'Estrella',
        anillo: 'Anillo', mitad: 'Mitad', escudo: 'Escudo', chevron: 'Chevrón', circulo: 'Círculo', rombo: 'Rombo',
        texto: 'Texto', vector: 'Vector (puntos moldeables)'
    };
    const MAX_CONTENIDO = 24; // letras de una capa de texto (figura o patrón)
    const CON_GROSOR = ['franja_diagonal', 'franja', 'cruz', 'anillo', 'chevron', 'estrella'];
    const PATRONES = {
        lineas_v: 'Líneas verticales', lineas_h: 'Líneas horizontales', diagonales: 'Diagonales', chevrones: 'Chevrones',
        ondas: 'Líneas curvas (ondas)', circulos: 'Círculos concéntricos', rayos: 'Rayos de sol', cuadros: 'Cuadros',
        rombos: 'Rombos', triangulos: 'Triángulos', hexagonos: 'Hexágonos (3 tonos)', panal: 'Panal', cubos: 'Cubos 3D',
        escamas: 'Escamas', lunares: 'Lunares', estrellas: 'Estrellas', texto: 'Texto repetido', degradado: 'Degradado multicolor',
        degradado_radial: 'Degradado radial (2 colores)', degradado_lineal: 'Degradado lineal (2 colores)', particulas: 'Partículas',
        grietas: 'Suelo agrietado (desierto)', militar: 'Camuflaje militar', liquido: 'Líquido viscoso', peludo: 'Peludo',
        mandala: 'Mandala', relampagos: 'Rayos eléctricos', tigre: 'Tigre', fuego: 'Fuego', manchado: 'Manchado', borroso: 'Borroso'
    };
    // dibujos al azar: guardan su semilla
    const CON_SEMILLA = ['particulas', 'grietas', 'militar', 'liquido', 'peludo', 'relampagos', 'tigre', 'fuego', 'manchado', 'borroso'];
    const CON_DENSIDAD = ['particulas', 'manchado']; // con "Cantidad"
    const CON_COLORES = ['degradado', 'militar']; // llevan la lista colores (2 a MAX_COLORES_DEGRADADO)
    const ESTILOS_DEGRADADO = { lineal: 'Lineal', radial: 'Radial', conico: 'Cónico' };
    const MAX_PUNTOS = 32, MAX_COLORES_DEGRADADO = 6;
    const SALAS = { jt_principal: 'Juegan Todos', real_futsal_1: 'Real Futsal', toromatch: 'ToroMatch', predio: 'Predio', torocup: 'ToroCup' };

    // RRGGBB o RRGGBBAA (con transparencia: capas y texto; la firma de la sala va siempre sin ella)
    const COLOR = /^[0-9a-f]{6}([0-9a-f]{2})?$/i;
    const hex = c => '#' + (COLOR.test(c || '') ? c : 'FFFFFF');
    const rad = g => (Number(g) || 0) * Math.PI / 180;
    const num = (v, def) => Number.isFinite(Number(v)) ? Number(v) : def;

    // HaxBall guarda el ángulo en 1/256 de vuelta: setTeamColors(equipo, grados, …) -> 256*grados/360|0
    const anguloInterno = grados => (((256 * num(grados, 0) / 360) | 0) % 256 + 256) % 256;
    const gradosDeInterno = sd => Math.round(sd * 360 / 256) % 360;

    // obs = lo que el motor vio pintar a HaxBall: { sd, texto: 'RRGGBB', colores: ['RRGGBB', …] }
    function coincideFirma(firma, obs) {
        if (!firma || !obs || firma.texto !== obs.texto) return false;
        const a = firma.colores || [], b = obs.colores || [];
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
        const d = Math.abs(anguloInterno(firma.angulo) - obs.sd) % 256;
        return Math.min(d, 256 - d) <= 1;
    }

    // La sala no le dice al cliente qué equipo es: solo se ven sus colores. Por eso el equipo y uniforme del diseño
    // se buscan en la lista de equipos (equipos.js) y se comparan los colores REALES de ese equipo en esa sala.
    // Los colores del diseño (asignacion.firma) son solo su base visual, editable. null = equipo que no está en
    // la lista (o firma a mano, ToroCup): entonces sí manda la firma exacta del diseño.
    function firmasDeEquipo(a, equipos, salaId) {
        const uniforme = a.uniforme || (a.tipo === 'especifica' ? '' : a.tipo);
        if (!a.equipo || !uniforme) return null;
        const firmas = [];
        for (const g of equipos || []) {
            if (salaId && !g.salas.includes(salaId)) continue;
            for (const e of g.equipos) if (e.nombre === a.equipo && e.uniformes[uniforme]) firmas.push(e.uniformes[uniforme]);
        }
        return firmas.length ? firmas : null;
    }

    function coincideKit(kit, obs, equipos, salaId) {
        const firmas = firmasDeEquipo(kit.asignacion, equipos, salaId);
        return firmas ? firmas.some(f => coincideFirma(f, obs)) : coincideFirma(kit.asignacion.firma, obs);
    }

    // Franjas base, igual que la textura de jugador de HaxBall. firma.sd (ángulo interno exacto) gana a firma.angulo.
    function base(ctx, firma) {
        const colores = firma && firma.colores && firma.colores.length ? firma.colores : ['E56E56'];
        const sd = firma && Number.isFinite(firma.sd) ? firma.sd : anguloInterno(firma ? firma.angulo : 0);
        ctx.save();
        ctx.translate(32, 32);
        ctx.rotate(Math.PI * sd / 128);
        const w = 64 / colores.length;
        let x = -32;
        for (const c of colores) {
            ctx.fillStyle = hex(c);
            ctx.fillRect(x, -32, w + 4, 64);
            x += w;
        }
        ctx.restore();
    }

    function trazarEstrella(ctx, puntas, rExt, rInt, cx = 0, cy = 0) {
        for (let i = 0; i < puntas * 2; i++) {
            const r = i % 2 ? rInt : rExt;
            const a = -Math.PI / 2 + i * Math.PI / puntas;
            if (i) ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
            else ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); // varias estrellas en un mismo trazo
        }
        ctx.closePath();
    }

    const poligono = (ctx, pts) => { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };

    // Figura de puntos editables (como un vector de Figma). Cada punto: curva 0 = esquina (que se puede
    // redondear con radio) y 1 = totalmente suave (curva de Catmull-Rom entre sus vecinos).
    function trazarVector(ctx, pts) {
        const n = Array.isArray(pts) ? pts.length : 0;
        if (n < 3) return;
        const P = i => pts[(i + n) % n];
        const ent = [], sal = [], tan = [];
        for (let i = 0; i < n; i++) {
            const a = P(i - 1), p = P(i), b = P(i + 1);
            const k = Math.max(0, Math.min(1, num(p.curva, 0)));
            tan.push({ x: (b.x - a.x) / 2 * k, y: (b.y - a.y) / 2 * k });
            const da = Math.hypot(a.x - p.x, a.y - p.y), db = Math.hypot(b.x - p.x, b.y - p.y);
            const r = k > 0 || da < 0.01 || db < 0.01 ? 0 : Math.min(Math.max(0, num(p.radio, 0)), da / 2, db / 2);
            ent.push(r ? { x: p.x + (a.x - p.x) / da * r, y: p.y + (a.y - p.y) / da * r } : p);
            sal.push(r ? { x: p.x + (b.x - p.x) / db * r, y: p.y + (b.y - p.y) / db * r } : p);
        }
        ctx.moveTo(sal[0].x, sal[0].y);
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n, t1 = tan[i], t2 = tan[j];
            if (t1.x || t1.y || t2.x || t2.y)
                ctx.bezierCurveTo(sal[i].x + t1.x / 3, sal[i].y + t1.y / 3, ent[j].x - t2.x / 3, ent[j].y - t2.y / 3, ent[j].x, ent[j].y);
            else ctx.lineTo(ent[j].x, ent[j].y);
            if (ent[j] !== sal[j]) ctx.quadraticCurveTo(P(j).x, P(j).y, sal[j].x, sal[j].y); // esquina redondeada
        }
        ctx.closePath();
    }

    // Puntos de una forma para convertirla en vector (mismo tamaño base que trazar). null = no se puede (anillo).
    function aVector(c) {
        const g = num(c.grosor, 1);
        const p = (x, y, extra) => Object.assign({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, curva: 0, radio: 0 }, extra);
        const estrella = (rExt, rInt) => Array.from({ length: 10 }, (_, i) => {
            const r = i % 2 ? rInt : rExt, a = -Math.PI / 2 + i * Math.PI / 5;
            return p(Math.cos(a) * r, Math.sin(a) * r);
        });
        const franja = [[-7 * g, -64], [7 * g, -64], [7 * g, 64], [-7 * g, 64]];
        switch (c.forma) {
            case 'rectangulo': {
                const esc = num(c.escala, 1) * (num(c.ancho, 1) + num(c.alto, 1)) / 2; // el radio era en px de textura
                const r = Math.min(12, num(c.radio, 0) / Math.max(0.1, esc));
                return [[-12, -12], [12, -12], [12, 12], [-12, 12]].map(([x, y]) => p(x, y, { radio: r }));
            }
            case 'franja': return franja.map(([x, y]) => p(x, y));
            case 'franja_diagonal': return franja.map(([x, y]) => p((x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2));
            case 'cruz': {
                const a = 6 * g;
                return [[-a, -64], [a, -64], [a, -a], [64, -a], [64, a], [a, a], [a, 64], [-a, 64], [-a, a], [-64, a], [-64, -a], [-a, -a]].map(([x, y]) => p(x, y));
            }
            case 'estrella': return estrella(14, Math.min(13, 6 * g));
            case 'mitad': return [[0, -64], [64, -64], [64, 64], [0, 64]].map(([x, y]) => p(x, y));
            case 'escudo': return [p(-12, -14), p(12, -14), p(12, 2, { curva: 0.5 }), p(0, 18), p(-12, 2, { curva: 0.5 })];
            case 'chevron': { const t = 12 * g; return [[-22, -8], [0, 8], [22, -8], [22, -8 + t], [0, 8 + t], [-22, -8 + t]].map(([x, y]) => p(x, y)); }
            case 'circulo': return Array.from({ length: 8 }, (_, i) => p(Math.cos(i * Math.PI / 4) * 10, Math.sin(i * Math.PI / 4) * 10, { curva: 1 }));
            case 'rombo': return [[0, -14], [10, 0], [0, 14], [-10, 0]].map(([x, y]) => p(x, y));
            case 'vector': return Array.isArray(c.puntos) ? c.puntos.map(q => Object.assign({}, q)) : null;
            default: return null;
        }
    }

    // Contorno de cada forma en su tamaño base. g = grosor (franjas, cruz, anillo, chevrón, estrella)
    function trazar(ctx, forma, g, puntos) {
        switch (forma) {
            case 'vector': trazarVector(ctx, puntos); break;
            case 'franja_diagonal': ctx.rotate(Math.PI / 4); ctx.rect(-7 * g, -64, 14 * g, 128); break;
            case 'franja': ctx.rect(-7 * g, -64, 14 * g, 128); break;
            case 'cruz': {
                const a = 6 * g; // un solo contorno: el borde no marca el cruce de los brazos
                poligono(ctx, [[-a, -64], [a, -64], [a, -a], [64, -a], [64, a], [a, a], [a, 64], [-a, 64], [-a, a], [-64, a], [-64, -a], [-a, -a]]);
                break;
            }
            case 'estrella': trazarEstrella(ctx, 5, 14, Math.min(13, 6 * g)); break;
            case 'anillo': ctx.arc(0, 0, 20, 0, Math.PI * 2); break;
            case 'mitad': ctx.rect(0, -64, 64, 128); break;
            case 'escudo':
                ctx.moveTo(-12, -14); ctx.lineTo(12, -14); ctx.lineTo(12, 0);
                ctx.quadraticCurveTo(12, 12, 0, 18); ctx.quadraticCurveTo(-12, 12, -12, 0);
                ctx.closePath();
                break;
            case 'chevron': { const t = 12 * g; poligono(ctx, [[-22, -8], [0, 8], [22, -8], [22, -8 + t], [0, 8 + t], [-22, -8 + t]]); break; }
            case 'circulo': ctx.arc(0, 0, 10, 0, Math.PI * 2); break;
            case 'rombo': poligono(ctx, [[0, -14], [10, 0], [0, 14], [-10, 0]]); break;
        }
    }

    // e = escala de la capa; ancho/alto estiran la forma. El borde y las esquinas se miden en px de textura.
    function trazarFigura(ctx, c, e) {
        const sx = e * num(c.ancho, 1), sy = e * num(c.alto, 1);
        ctx.beginPath();
        if (c.forma === 'rectangulo') {
            const w = 24 * sx, h = 24 * sy; // esquinas siempre redondas aunque se estire
            ctx.roundRect(-w / 2, -h / 2, w, h, Math.max(0, Math.min(num(c.radio, 0), w / 2, h / 2)));
        } else {
            ctx.save();
            ctx.scale(sx, sy);
            trazar(ctx, c.forma, num(c.grosor, 1), c.puntos);
            ctx.restore(); // el trazado ya quedó transformado: el borde no se estira
        }
    }

    // Texto escrito como figura: centrado en la capa, 16 px a escala 1; ancho y alto lo estiran. Borde en px de textura, como el número.
    function textoFigura(ctx, c, e) {
        const txt = String(c.contenido || '');
        if (!txt) return;
        const f = fuenteDe(c), sx = e * num(c.ancho, 1), sy = e * num(c.alto, 1);
        ctx.scale(sx, sy);
        ctx.font = `${f.peso} ${Math.round(16 * f.ajuste)}px ${f.css}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        const borde = num(c.borde, 0);
        if (borde > 0) { ctx.lineWidth = borde / Math.sqrt(sx * sy); ctx.strokeStyle = hex(c.colorBorde); ctx.strokeText(txt, 0, 0); }
        ctx.fillStyle = hex(c.color);
        ctx.fillText(txt, 0, 0);
    }

    function figura(ctx, c, e) {
        if (c.forma === 'texto') { textoFigura(ctx, c, e); return; }
        const g = num(c.grosor, 1);
        trazarFigura(ctx, c, e);
        const borde = num(c.borde, 0);
        ctx.lineJoin = 'round';
        if (c.forma === 'anillo') { // el anillo es un trazo: el borde lo rodea por fuera y por dentro
            if (borde > 0) { ctx.lineWidth = 5 * g * e + 2 * borde; ctx.strokeStyle = hex(c.colorBorde); ctx.stroke(); }
            ctx.lineWidth = 5 * g * e;
            ctx.strokeStyle = hex(c.color);
            ctx.stroke();
            return;
        }
        ctx.fillStyle = hex(c.color);
        ctx.fill();
        // Patrón dentro de la figura, sobre su color. 110 = lo más lejos del centro de la capa que se ve en el disco.
        if (c.relleno && PATRONES[c.relleno.patron]) {
            ctx.save();
            ctx.clip();
            ctx.globalAlpha *= Math.max(0, Math.min(1, num(c.relleno.opacidad, 1)));
            ctx.rotate(rad(c.relleno.rot));
            patron(ctx, c.relleno, 110);
            ctx.restore();
            trazarFigura(ctx, c, e); // el patrón usó su propio trazado: se rehace el de la figura para el borde
        }
        if (borde > 0) { ctx.lineWidth = borde; ctx.strokeStyle = hex(c.colorBorde); ctx.stroke(); }
    }

    function hexagono(ctx, cx, cy, r) {
        ctx.moveTo(cx + r, cy);
        for (let i = 1; i < 6; i++) ctx.lineTo(cx + r * Math.cos(i * Math.PI / 3), cy + r * Math.sin(i * Math.PI / 3));
        ctx.closePath();
    }

    const mezcla = (a, b) => '#' + [0, 2, 4, 6].map(i => Math.round((parseInt(a.substr(i, 2) || 'FF', 16) + parseInt(b.substr(i, 2) || 'FF', 16)) / 2).toString(16).padStart(2, '0')).join('');

    // Paradas de un degradado de varios colores: cada color es una franja del mismo ancho y el cambio entre
    // franjas ocupa "intensidad" de ese ancho (1 = mezcla suave de centro a centro, 0 = cambio de golpe).
    // cerrar (cónico): el último color también se mezcla con el primero donde se juntan.
    function paradas(g, colores, intensidad, cerrar) {
        const n = colores.length;
        const c = colores.map(x => (COLOR.test(x || '') ? x : 'FFFFFF'));
        if (n < 2) { g.addColorStop(0, hex(c[0])); g.addColorStop(1, hex(c[0])); return; }
        const s = Math.max(0, Math.min(1, num(intensidad, 1))), paso = 1 / n, m = s * paso / 2;
        const borde = cerrar && m > 0 ? mezcla(c[n - 1], c[0]) : null;
        g.addColorStop(0, borde || hex(c[0]));
        if (borde) g.addColorStop(m, hex(c[0]));
        for (let i = 1; i < n; i++) {
            g.addColorStop(i * paso - m, hex(c[i - 1]));
            g.addColorStop(i * paso + m, hex(c[i]));
        }
        if (borde) g.addColorStop(1 - m, hex(c[n - 1]));
        g.addColorStop(1, borde || hex(c[n - 1]));
    }

    // Patrón que cubre todo el círculo (el clip lo recorta). Se dibuja centrado y ya rotado.
    // L = mitad del lado del cuadrado que cubre (48 en una capa; más dentro de una figura movida).
    function patron(ctx, c, L = 48) {
        const s = 8 * num(c.escala, 1);
        const n = Math.ceil(L / s) + 1; // celdas por lado para cubrir [-L, L]
        const c1 = hex(c.color), c2 = hex(c.color2);
        ctx.fillStyle = c1;
        switch (c.patron) {
            case 'diagonales': ctx.rotate(Math.PI / 4); // sigue como líneas verticales
            // falls through
            case 'lineas_v': for (let x = -L; x <= L; x += s) ctx.fillRect(x - s * 0.2, -L, s * 0.4, 2 * L); break;
            case 'lineas_h': for (let y = -L; y <= L; y += s) ctx.fillRect(-L, y - s * 0.2, 2 * L, s * 0.4); break;
            case 'cuadros':
                for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
                    ctx.fillStyle = (i + j) & 1 ? c2 : c1;
                    ctx.fillRect(i * s, j * s, s, s);
                }
                break;
            case 'rombos':
                ctx.rotate(Math.PI / 4);
                for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (!((i + j) & 1)) ctx.fillRect(i * s, j * s, s, s);
                ctx.strokeStyle = c2; ctx.lineWidth = Math.max(0.6, s * 0.08);
                ctx.beginPath();
                for (let x = -L; x <= L; x += s) { ctx.moveTo(x, -L); ctx.lineTo(x, L); ctx.moveTo(-L, x); ctx.lineTo(L, x); }
                ctx.stroke();
                break;
            case 'panal': {
                const r = s * 0.6, dx = r * 1.5, dy = r * Math.sqrt(3);
                ctx.strokeStyle = c1; ctx.lineWidth = Math.max(0.7, s * 0.1);
                ctx.beginPath();
                for (let i = -Math.ceil(L / dx) - 1; i * dx <= L + dx; i++)
                    for (let j = -Math.ceil(L / dy) - 1; j * dy <= L + dy; j++)
                        hexagono(ctx, i * dx, j * dy + (i & 1 ? dy / 2 : 0), r);
                ctx.stroke();
                break;
            }
            case 'lunares':
                ctx.beginPath();
                for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
                    const x = i * s + (j & 1 ? s / 2 : 0), y = j * s;
                    ctx.moveTo(x + s * 0.22, y);
                    ctx.arc(x, y, s * 0.22, 0, Math.PI * 2);
                }
                ctx.fill();
                break;
            case 'degradado_radial': {
                const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 32 * num(c.escala, 1));
                g.addColorStop(0, c1); g.addColorStop(1, c2);
                ctx.fillStyle = g; ctx.fillRect(-L, -L, 2 * L, 2 * L);
                break;
            }
            case 'degradado_lineal': {
                const g = ctx.createLinearGradient(-32 * num(c.escala, 1), 0, 32 * num(c.escala, 1), 0);
                g.addColorStop(0, c1); g.addColorStop(1, c2);
                ctx.fillStyle = g; ctx.fillRect(-L, -L, 2 * L, 2 * L);
                break;
            }
            case 'degradado': {
                const cols = Array.isArray(c.colores) && c.colores.length ? c.colores : [c.color, c.color2];
                const R = 32 * num(c.escala, 1);
                const g = c.estilo === 'radial' ? ctx.createRadialGradient(0, 0, 0, 0, 0, R)
                    : c.estilo === 'conico' ? ctx.createConicGradient(-Math.PI / 2, 0, 0)
                    : ctx.createLinearGradient(-R, 0, R, 0);
                paradas(g, cols, c.intensidad, c.estilo === 'conico'); // el cónico vuelve al primer color: sin costura
                ctx.fillStyle = g; ctx.fillRect(-L, -L, 2 * L, 2 * L);
                break;
            }
            case 'particulas': particulas(ctx, c, s, n, c1, c2); break;
            case 'grietas': grietas(ctx, c, s, L, c1, c2); break;
            case 'militar': militar(ctx, c, s, L); break;
            case 'liquido': liquido(ctx, c, s, L, c1, c2); break;
            case 'peludo': peludo(ctx, c, s, L, c1, c2); break;
            case 'mandala': mandala(ctx, s, L, c1, c2); break;
            case 'relampagos': relampagos(ctx, c, s, L, c1, c2); break;
            case 'tigre': tigre(ctx, c, s, L, c1, c2); break;
            case 'fuego': fuego(ctx, c, s, L, c1, c2); break;
            case 'manchado': manchado(ctx, c, s, L, c1, c2); break;
            case 'borroso': borroso(ctx, c, s, L, c1, c2); break;
            case 'chevrones': { // franjas en V, una sobre otra
                const p = s * 1.5, a = s * 1.5, h = s, t = s * 0.6; // separación, medio ancho y alto de la V, grosor
                const k0 = -Math.ceil(L / a) - 1, k1 = -k0;
                ctx.beginPath();
                for (let y = -(Math.ceil(L / p) + 2) * p; y <= L; y += p) {
                    const pts = [];
                    for (let k = k0; k <= k1; k++) pts.push([k * a, y + (k & 1 ? h : 0)]);
                    for (let k = k1; k >= k0; k--) pts.push([k * a, y + t + (k & 1 ? h : 0)]);
                    poligono(ctx, pts);
                }
                ctx.fill();
                break;
            }
            case 'ondas': { // líneas curvas paralelas
                const p = s * 1.25, A = s * 0.4, w = Math.PI * 2 / (s * 4), paso = s / 4;
                ctx.strokeStyle = c1; ctx.lineWidth = s * 0.4;
                ctx.beginPath();
                for (let y = -(Math.ceil(L / p) + 1) * p; y <= L + p; y += p) {
                    ctx.moveTo(-L, y + A * Math.sin(-L * w));
                    for (let x = -L + paso; x < L + paso; x += paso) ctx.lineTo(x, y + A * Math.sin(x * w));
                }
                ctx.stroke();
                break;
            }
            case 'circulos': // anillos alrededor del centro del patrón
                ctx.strokeStyle = c1; ctx.lineWidth = s * 0.4;
                ctx.beginPath();
                for (let r = s; r < L * 1.5; r += s) { ctx.moveTo(r, 0); ctx.arc(0, 0, r, 0, Math.PI * 2); }
                ctx.stroke();
                break;
            case 'rayos': { // la escala cambia cuántos rayos hay
                const k = 2 * Math.max(3, Math.round(8 / num(c.escala, 1))), R = L * 1.5;
                ctx.beginPath();
                for (let i = 0; i < k; i += 2) { ctx.moveTo(0, 0); ctx.arc(0, 0, R, i * Math.PI * 2 / k, (i + 1) * Math.PI * 2 / k); ctx.closePath(); }
                ctx.fill();
                break;
            }
            case 'triangulos': { // hacia arriba en color y hacia abajo en el secundario
                const a = s * 1.5, h = a * Math.sqrt(3) / 2, filas = Math.ceil(L / h) + 1, cols = Math.ceil(2 * L / a) + 2;
                ctx.fillStyle = c2; ctx.fillRect(-L, -L, 2 * L, 2 * L);
                ctx.fillStyle = c1;
                ctx.beginPath();
                for (let j = -filas; j <= filas; j++)
                    for (let k = -cols; k <= cols; k++)
                        if (!((k + j) & 1)) poligono(ctx, [[k * a / 2, (j + 1) * h], [(k + 2) * a / 2, (j + 1) * h], [(k + 1) * a / 2, j * h]]);
                ctx.fill();
                break;
            }
            case 'hexagonos': { // color, secundario y su mezcla: nunca dos iguales juntos
                const r = s * 0.75, dx = r * 1.5, dy = r * Math.sqrt(3);
                ctx.fillStyle = mezcla(c1.slice(1), c2.slice(1)); ctx.fillRect(-L, -L, 2 * L, 2 * L);
                [c1, c2].forEach((col, tono) => {
                    ctx.fillStyle = col;
                    ctx.beginPath();
                    for (let i = -Math.ceil(L / dx) - 1; i * dx <= L + dx; i++)
                        for (let j = -Math.ceil(L / dy) - 1; j * dy <= L + dy; j++)
                            if (tonoHexagono(i, j) === tono) hexagono(ctx, i * dx, j * dy + (i & 1 ? dy / 2 : 0), r);
                    ctx.fill();
                });
                break;
            }
            case 'cubos': { // cara de arriba en color, izquierda en el secundario y derecha en su mezcla
                const r = s * 0.9, w = r * Math.sqrt(3) / 2, dy = r * 1.5;
                ctx.fillStyle = mezcla(c1.slice(1), c2.slice(1)); ctx.fillRect(-L, -L, 2 * L, 2 * L);
                const caras = [[c1, (x, y) => [[x, y - r], [x + w, y - r / 2], [x, y], [x - w, y - r / 2]]],
                               [c2, (x, y) => [[x, y], [x, y + r], [x - w, y + r / 2], [x - w, y - r / 2]]]];
                for (const [col, cara] of caras) {
                    ctx.fillStyle = col;
                    ctx.beginPath();
                    for (let j = -Math.ceil(L / dy) - 1; j * dy <= L + dy; j++)
                        for (let i = -Math.ceil(L / (2 * w)) - 1; i * 2 * w <= L + 2 * w; i++) poligono(ctx, cara(i * 2 * w + (j & 1 ? w : 0), j * dy));
                    ctx.fill();
                }
                break;
            }
            case 'escamas': { // en color, con el contorno en el secundario
                const r = s * 0.75;
                ctx.fillRect(-L, -L, 2 * L, 2 * L);
                ctx.strokeStyle = c2; ctx.lineWidth = Math.max(0.6, s * 0.1);
                ctx.beginPath();
                for (let j = -Math.ceil(L / r) - 1; j * r <= L + r; j++)
                    for (let i = -Math.ceil(L / (2 * r)) - 1; i * 2 * r <= L + 2 * r; i++) {
                        const x = i * 2 * r + (j & 1 ? r : 0), y = j * r;
                        ctx.moveTo(x + r, y);
                        ctx.arc(x, y, r, 0, Math.PI); // mitad de abajo
                    }
                ctx.stroke();
                break;
            }
            case 'texto': { // lo escrito, repetido en filas corridas como ladrillos
                const txt = String(c.contenido || '');
                if (!txt) break;
                const f = fuenteDe(c), alto = s * 1.1, p = alto * 1.4;
                ctx.font = `${f.peso} ${Math.round(alto * f.ajuste * 10) / 10}px ${f.css}`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                const w = Math.max(alto, ctx.measureText(txt + ' ').width || alto * 0.6 * (txt.length + 1));
                for (let j = -Math.ceil(L / p) - 1; j * p <= L + p; j++)
                    for (let x = -Math.ceil(L / w) * w - (j & 1 ? w / 2 : 0); x <= L; x += w) ctx.fillText(txt, x, j * p);
                break;
            }
            case 'estrellas': {
                const p = s * 1.25, R = p * 0.36;
                ctx.beginPath();
                for (let j = -Math.ceil(L / p) - 1; j * p <= L + p; j++)
                    for (let i = -Math.ceil(L / p) - 1; i * p <= L + p; i++) trazarEstrella(ctx, 5, R, R * 0.45, i * p + (j & 1 ? p / 2 : 0), j * p);
                ctx.fill();
                break;
            }
        }
    }

    // Hexágono (i, j) de una grilla con las columnas impares corridas media fila: en coordenadas axiales (q, r),
    // q - r mod 3 cambia con cada vecino, así que tres tonos alcanzan para que dos vecinos nunca se repitan.
    const tonoHexagono = (i, j) => (((i - (j - (i - (i & 1)) / 2)) % 3) + 3) % 3;

    // Número al azar repetible (mulberry32): las mismas partículas en el Taller, en el juego y en cada equipo
    function azar(a, b, c) {
        let t = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0;
        return () => {
            t = (t + 0x6D2B79F5) >>> 0;
            let r = Math.imul(t ^ (t >>> 15), 1 | t);
            r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
            return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
    }

    // Una partícula por celda de la grilla (como mucho): una piedra de contorno, tamaño, giro, color y lugar al azar según la semilla.
    // Depende de la celda y no del orden de dibujo: un relleno más grande muestra las mismas en el mismo lugar.
    // Las piedras se calculan una vez (un trazo por color) y se reutilizan: el Taller redibuja la vista y las miniaturas en
    // cada cambio, y calcularlas cada vez trababa la vista con varias capas de partículas. Dibujarlas = dos rellenos.
    function particulas(ctx, c, s, n, c1, c2) {
        const [a, b] = piedras(num(c.semilla, 1) | 0, Math.max(0, Math.min(1, num(c.densidad, 0.6))), s, n);
        ctx.fillStyle = c1;
        rellenar(ctx, a);
        ctx.fillStyle = c2;
        rellenar(ctx, b);
    }

    const cachePiedras = new Map();
    function piedras(semilla, densidad, s, n) {
        const clave = semilla + '|' + densidad + '|' + s + '|' + n;
        let p = cachePiedras.get(clave);
        if (p) return p;
        p = [nuevoTrazo(), nuevoTrazo()];
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
            const r = azar(semilla, i, j);
            if (r() > densidad) continue;
            const x = (i + r()) * s, y = (j + r()) * s, t = s * (0.08 + 0.36 * r() * r());
            const giro = r() * Math.PI * 2, alto = 0.55 + 0.45 * r(); // alargada o redonda
            piedra(r() < 0.5 ? p[0] : p[1], r, t, x, y, Math.cos(giro), Math.sin(giro), alto);
        }
        if (cachePiedras.size >= 64) cachePiedras.delete(cachePiedras.keys().next().value); // la más vieja
        cachePiedras.set(clave, p);
        return p;
    }

    // Sin Path2D (pruebas en Node) se anota el trazo y se repite sobre el lienzo
    const nuevoTrazo = () => (typeof Path2D !== 'undefined' ? new Path2D() : Object.assign([], {
        moveTo(...a) { this.push(['moveTo', a]); },
        lineTo(...a) { this.push(['lineTo', a]); },
        quadraticCurveTo(...a) { this.push(['quadraticCurveTo', a]); },
        closePath() { this.push(['closePath', []]); }
    }));
    function rellenar(ctx, trazo, regla = 'nonzero') {
        if (!Array.isArray(trazo)) return ctx.fill(trazo, regla);
        ctx.beginPath();
        trazo.forEach(([f, a]) => ctx[f](...a));
        ctx.fill(regla);
    }

    // Piedra: de 5 a 9 puntos a distancia y ángulo al azar, cada esquina suave o en punta (ninguna sale igual a otra).
    // Va con su lugar (x, y), giro (cos, sin) y alto ya aplicados, porque comparte el trazo con las demás.
    // suaveSiempre (camuflaje): todas las esquinas curvas, sin cambiar el azar de las partículas ya guardadas.
    function piedra(trazo, r, t, x, y, cos, sin, alto, suaveSiempre) {
        const k = 5 + ((r() * 5) | 0), suave = r(), p = [];
        for (let i = 0; i < k; i++) {
            const a = (i + 0.15 + 0.7 * r()) / k * Math.PI * 2, d = t * (0.55 + 0.45 * r());
            const u = Math.cos(a) * d, v = Math.sin(a) * d * alto;
            p.push([x + u * cos - v * sin, y + u * sin + v * cos]);
        }
        const medio = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
        const ini = medio(p[k - 1], p[0]);
        trazo.moveTo(ini[0], ini[1]);
        for (let i = 0; i < k; i++) {
            const q = p[i], m = medio(q, p[(i + 1) % k]);
            if (suaveSiempre || r() < suave) trazo.quadraticCurveTo(q[0], q[1], m[0], m[1]);
            else { trazo.lineTo(q[0], q[1]); trazo.lineTo(m[0], m[1]); }
        }
        trazo.closePath();
    }

    // Camuflaje militar: el primer color de fondo y, encima, una tanda de manchas por cada color siguiente (más chicas cada
    // tanda, para que se vean todos). Cada mancha son 2 a 4 lóbulos curvos en fila. Como las partículas, depende de la semilla
    // y de la celda y se calcula una vez; el trazo se arma como texto SVG (como placasSuelo) y se crea de una vez.
    function militar(ctx, c, s, L) {
        const cols = Array.isArray(c.colores) && c.colores.length >= 2 ? c.colores : [c.color, c.color2];
        const t = s * 2.2;
        ctx.fillStyle = hex(cols[0]);
        ctx.fillRect(-L, -L, 2 * L, 2 * L);
        manchasMilitar(num(c.semilla, 1) | 0, t, Math.ceil(L / t) + 1, cols.length - 1).forEach((trazo, k) => {
            ctx.fillStyle = hex(cols[k + 1]);
            rellenar(ctx, trazo);
        });
    }

    const f2 = v => Math.round(v * 100) / 100;
    const trazoSvg = () => ({
        d: '',
        moveTo(x, y) { this.d += 'M' + f2(x) + ' ' + f2(y); },
        lineTo(x, y) { this.d += 'L' + f2(x) + ' ' + f2(y); },
        quadraticCurveTo(a, b, x, y) { this.d += 'Q' + f2(a) + ' ' + f2(b) + ' ' + f2(x) + ' ' + f2(y); },
        closePath() { this.d += 'Z'; }
    });
    const cacheMilitar = new Map();
    function manchasMilitar(semilla, t, m, n) {
        const clave = semilla + '|' + t + '|' + m + '|' + n;
        let p = cacheMilitar.get(clave);
        if (p) return p;
        p = [];
        for (let k = 0; k < n; k++) {
            const trazo = trazoSvg(), tam = t * Math.max(0.2, 0.42 - 0.05 * k);
            for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
                const r = azar(semilla + k * 104729, i, j);
                if (r() > 0.6) continue;
                const x = (i + r()) * t, y = (j + r()) * t, giro = r() * Math.PI, lobulos = 2 + ((r() * 3) | 0);
                const cos = Math.cos(giro), sin = Math.sin(giro);
                for (let l = 0; l < lobulos; l++) {
                    const a = (l - (lobulos - 1) / 2) * tam * 0.9, b = (r() - 0.5) * tam * 0.6, g = r() * Math.PI * 2; // a lo largo y de costado
                    piedra(trazo, r, tam * (0.7 + 0.4 * r()), x + a * cos - b * sin, y + a * sin + b * cos, Math.cos(g), Math.sin(g), 0.6 + 0.4 * r(), true);
                }
            }
            p.push(typeof Path2D !== 'undefined' ? new Path2D(trazo.d) : trazo.d); // sin Path2D (pruebas en Node) queda el texto
        }
        if (cacheMilitar.size >= 64) cacheMilitar.delete(cacheMilitar.keys().next().value); // la más vieja
        cacheMilitar.set(clave, p);
        return p;
    }

    // Suelo agrietado (barro seco): placas de un diagrama de Voronoi con un punto al azar por celda. Cada placa se achica un
    // poco distinto (el ancho de su grieta) y redondea sus esquinas. Como las partículas, depende de la semilla y de la celda
    // y se calcula una vez. color = el suelo, color2 = las grietas (cada uno con su propia translucidez).
    function grietas(ctx, c, s, L, c1, c2) {
        const t = s * 1.5, [placas, huecos] = placasSuelo(num(c.semilla, 1) | 0, t, Math.ceil(L / t) + 2);
        ctx.fillStyle = c2;
        rellenar(ctx, huecos, 'evenodd');
        ctx.fillStyle = c1;
        rellenar(ctx, placas);
    }

    const VECINOS = [];
    for (let d = 1; d <= 2; d++) for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) if (Math.max(Math.abs(di), Math.abs(dj)) === d) VECINOS.push([di, dj]);
    const cacheSuelo = new Map();
    function placasSuelo(semilla, t, m) {
        const clave = semilla + '|' + t + '|' + m;
        let p = cacheSuelo.get(clave);
        if (p) return p;
        // El trazo se arma como texto SVG y se crea de una vez: miles de llamadas a Path2D tardaban ~1 s en un relleno chico
        let d = '';
        // El punto y el hueco de cada celda, una sola vez (cada placa mira a sus 24 vecinos)
        const a = m + 2, fila = 2 * a + 1, sitios = new Float64Array(fila * fila * 3), k = (i, j) => ((i + a) * fila + j + a) * 3;
        for (let i = -a; i <= a; i++) for (let j = -a; j <= a; j++) {
            const r = azar(semilla, i, j), q = k(i, j);
            sitios[q] = (i + 0.1 + 0.8 * r()) * t; sitios[q + 1] = (j + 0.1 + 0.8 * r()) * t; sitios[q + 2] = t * (0.04 + 0.07 * r());
        }
        for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
            const q = k(i, j), x = sitios[q], y = sitios[q + 1], hueco = sitios[q + 2];
            let pol = [[(i - 2) * t, (j - 2) * t], [(i + 3) * t, (j - 2) * t], [(i + 3) * t, (j + 3) * t], [(i - 2) * t, (j + 3) * t]];
            // Su celda: lo que queda más cerca de su punto que de los 24 vecinos (primero los 8 de al lado), corrida "hueco" hacia adentro
            for (const [di, dj] of VECINOS) {
                const v = k(i + di, j + dj), qx = sitios[v], qy = sitios[v + 1], d = Math.hypot(qx - x, qy - y), ux = (qx - x) / d, uy = (qy - y) / d;
                pol = recortar(pol, ux, uy, ((x + qx) * ux + (y + qy) * uy) / 2 - hueco);
                if (pol.length < 3) break;
            }
            if (pol.length > 2) d += placa(pol);
        }
        const lado = (m - 1) * t, cuadro = `M${-lado} ${-lado}H${lado}V${lado}H${-lado}Z`;
        // Las placas, y el cuadrado con las placas como agujeros (las grietas). Sin Path2D (pruebas en Node) queda el texto.
        p = typeof Path2D !== 'undefined' ? [new Path2D(d), new Path2D(cuadro + d)] : [d, cuadro + d];
        if (cacheSuelo.size >= 64) cacheSuelo.delete(cacheSuelo.keys().next().value); // la más vieja
        cacheSuelo.set(clave, p);
        return p;
    }

    // Lo que queda de un polígono convexo del lado x·ux + y·uy <= lim
    function recortar(pol, ux, uy, lim) {
        if (pol.every(a => a[0] * ux + a[1] * uy <= lim)) return pol; // ese vecino no la toca (la mayoría de los lejanos)
        const res = [];
        for (let k = 0; k < pol.length; k++) {
            const a = pol[k], b = pol[(k + 1) % pol.length];
            const da = a[0] * ux + a[1] * uy - lim, db = b[0] * ux + b[1] * uy - lim;
            if (da <= 0) res.push(a);
            if ((da <= 0) !== (db <= 0)) { const f = da / (da - db); res.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
        }
        return res;
    }

    function placa(pol) { // esquinas redondeadas: cada una curva desde el 30 % de sus dos lados
        const n = pol.length, f = v => +v.toFixed(2), en = (a, b) => f(a[0] + (b[0] - a[0]) * 0.3) + ' ' + f(a[1] + (b[1] - a[1]) * 0.3);
        let d = '';
        for (let k = 0; k < n; k++) {
            const q = pol[k];
            d += (k ? 'L' : 'M') + en(q, pol[(k + n - 1) % n]) + 'Q' + f(q[0]) + ' ' + f(q[1]) + ' ' + en(q, pol[(k + 1) % n]);
        }
        return d + 'Z';
    }

    // Patrones nuevos de noviembre de 2026. Los de azar dependen de la semilla y de la celda, como las partículas, y se arman
    // una vez como texto SVG (como placasSuelo): guardado(clave, armar) guarda un trazo por color. Cada uno pone un tamaño
    // mínimo a sus celdas según L: dentro de una figura (L = 110) y a escala 0,25 eran decenas de miles de trazos.
    const cacheDibujos = new Map();
    function guardado(clave, armar) {
        let p = cacheDibujos.get(clave);
        if (p) return p;
        p = armar().map(t => (typeof Path2D !== 'undefined' ? new Path2D(t.d) : t.d)); // sin Path2D (pruebas en Node) queda el texto
        if (cacheDibujos.size >= 96) cacheDibujos.delete(cacheDibujos.keys().next().value); // el más viejo
        cacheDibujos.set(clave, p);
        return p;
    }
    const semillaDe = c => num(c.semilla, 1) | 0;
    function circuloSvg(t, x, y, r) {
        t.d += `M${f2(x + r)} ${f2(y)}A${f2(r)} ${f2(r)} 0 1 0 ${f2(x - r)} ${f2(y)}A${f2(r)} ${f2(r)} 0 1 0 ${f2(x + r)} ${f2(y)}Z`;
    }

    // Líquido viscoso: filas de una capa espesa que chorrea (color), cada gota con la punta hinchada y un brillo (secundario)
    function liquido(ctx, c, s, L, c1, c2) {
        const u = Math.max(s, L / 14), p = u * 3.5, sem = semillaDe(c);
        const [cuerpo, brillo] = guardado(`liquido|${sem}|${u}|${L}`, () => {
            const t = trazoSvg(), b = trazoSvg(), filas = Math.ceil(L / p) + 1, ancho = L + 2 * u;
            for (let j = -filas - 1; j <= filas; j++) {
                const r = azar(sem, j, 11), y0 = j * p, y1 = y0 + u * (0.6 + 0.5 * r());
                const gotas = []; // de izquierda a derecha; el borde de abajo se recorre al revés
                for (let x = -ancho; x < ancho;) {
                    const w = u * (0.35 + 0.5 * r()), f = w * 0.5, cx = x + f + w / 2 + u * (0.1 + 0.7 * r());
                    const rb = w / 2 * (1.15 + 0.3 * r());
                    gotas.push([cx, w, f, rb, y1 + Math.max(f + rb * 0.6 + 0.2, u * (0.2 + 2.6 * r() * r()))]); // casi todas cortas
                    x = cx + w / 2 + f;
                }
                t.moveTo(-ancho, y0); t.lineTo(ancho, y0); t.lineTo(ancho, y1);
                for (let k = gotas.length - 1; k >= 0; k--) {
                    const [cx, w, f, rb, yb] = gotas[k], de = cx + w / 2, iz = cx - w / 2;
                    t.lineTo(de + f, y1);
                    t.quadraticCurveTo(de, y1, de, y1 + f); // la gota nace con una curva, como algo espeso
                    t.lineTo(de, yb - rb * 0.6);
                    t.quadraticCurveTo(cx + rb, yb - rb * 0.3, cx + rb, yb + rb * 0.2);
                    t.quadraticCurveTo(cx + rb, yb + rb * 1.1, cx, yb + rb * 1.1);
                    t.quadraticCurveTo(cx - rb, yb + rb * 1.1, cx - rb, yb + rb * 0.2);
                    t.quadraticCurveTo(cx - rb, yb - rb * 0.3, iz, yb - rb * 0.6);
                    t.lineTo(iz, y1 + f);
                    t.quadraticCurveTo(iz, y1, iz - f, y1);
                    circuloSvg(b, cx - rb * 0.35, yb + rb * 0.15, rb * 0.28);
                }
                t.lineTo(-ancho, y1); t.closePath();
            }
            return [t, b];
        });
        ctx.fillStyle = c1; rellenar(ctx, cuerpo);
        ctx.fillStyle = c2; rellenar(ctx, brillo);
    }

    // Peludo: el pelaje (color) cubierto de pelos cortos y curvos, casi todos hacia abajo, en el secundario y en la mezcla de los dos
    function peludo(ctx, c, s, L, c1, c2) {
        const u = Math.max(s * 0.55, L / 40), sem = semillaDe(c);
        const [mezclados, mechones] = guardado(`peludo|${sem}|${u}|${L}`, () => {
            const t = [trazoSvg(), trazoSvg()], n = Math.ceil(L / u) + 1;
            for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
                const r = azar(sem, i, j);
                for (let k = 0; k < 2; k++) {
                    const x = (i + r()) * u, y = (j + r()) * u, a = Math.PI / 2 + (r() - 0.5) * 1.1, l = u * (1.2 + 1.2 * r()), cv = (r() - 0.5) * l * 0.7;
                    const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, tr = t[r() < 0.5 ? 0 : 1];
                    tr.moveTo(x, y);
                    tr.quadraticCurveTo((x + ex) / 2 - Math.sin(a) * cv, (y + ey) / 2 + Math.cos(a) * cv, ex, ey);
                }
            }
            return t;
        });
        ctx.fillRect(-L, -L, 2 * L, 2 * L);
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(0.3, u * 0.16);
        ctx.strokeStyle = mezcla(c1.slice(1), c2.slice(1)); ctx.stroke(mezclados);
        ctx.strokeStyle = c2; ctx.stroke(mechones);
    }

    // Mandala: anillos alrededor del centro que se turnan entre pétalos (color, con otro más chico en el secundario adentro),
    // puntos (secundario) y puntas (color). La escala cambia el ancho de los anillos.
    function mandala(ctx, s, L, c1, c2) {
        const paso = Math.max(s * 1.6, L / 24);
        const [a, b] = guardado(`mandala|${paso}|${L}`, () => {
            const t = trazoSvg(), u = trazoSvg();
            circuloSvg(u, 0, 0, paso * 0.4);
            for (let i = 0, r = paso; r - paso / 2 < L * 1.45; i++, r += paso) {
                const k = Math.min(64, 8 + 4 * i), h = paso * 0.45, ancho = Math.min(paso * 0.32, Math.PI * r / k * 0.85);
                for (let q = 0; q < k; q++) {
                    const ang = (q + (i & 1) * 0.5) / k * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
                    const P = (rr, lado) => [cs * rr - sn * lado, sn * rr + cs * lado]; // a rr del centro y "lado" de costado
                    if (i % 3 === 0) { petalo(t, P, r - h, r + h, ancho); petalo(u, P, r - h * 0.5, r + h * 0.6, ancho * 0.45); }
                    else if (i % 3 === 1) { const [x, y] = P(r, 0); circuloSvg(u, x, y, Math.min(paso * 0.18, ancho * 0.6)); }
                    else { const [x0, y0] = P(r - h, -ancho), [x1, y1] = P(r + h, 0), [x2, y2] = P(r - h, ancho); t.moveTo(x0, y0); t.lineTo(x1, y1); t.lineTo(x2, y2); t.closePath(); }
                }
            }
            return [t, u];
        });
        ctx.fillStyle = c1; rellenar(ctx, a);
        ctx.fillStyle = c2; rellenar(ctx, b);
    }
    function petalo(t, P, ini, fin, ancho) { // almendra de ini a fin (distancias al centro), más ancha al medio
        const [x0, y0] = P(ini, 0), [x1, y1] = P(fin, 0), m = (ini + fin) / 2, [ax, ay] = P(m, ancho * 2), [bx, by] = P(m, -ancho * 2);
        t.moveTo(x0, y0); t.quadraticCurveTo(ax, ay, x1, y1); t.quadraticCurveTo(bx, by, x0, y0); t.closePath();
    }

    // Rayos eléctricos: zigzag hacia abajo con ramas, en el color, con un brillo alrededor en el secundario
    function relampagos(ctx, c, s, L, c1, c2) {
        const u = Math.max(s * 3.2, L / 16), sem = semillaDe(c);
        const [rayos] = guardado(`relampagos|${sem}|${u}|${L}`, () => {
            const t = trazoSvg(), n = Math.ceil(L / u) + 1;
            for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
                const r = azar(sem, i, j);
                if (r() > 0.55) continue;
                let x = (i + 0.2 + 0.6 * r()) * u, y = (j + 0.1 * r()) * u;
                const pasos = 6 + ((r() * 4) | 0), dy = u * (1.2 + 0.8 * r()) / pasos, deriva = (r() - 0.5) * 0.8;
                t.moveTo(x, y);
                for (let k = 1; k <= pasos; k++) {
                    x += (deriva + (r() - 0.5) * 1.6) * dy; y += dy;
                    t.lineTo(x, y);
                    if (k < pasos - 1 && r() < 0.3) { // una rama hacia un costado y de vuelta al rayo
                        let bx = x, by = y;
                        const lado = r() < 0.5 ? -1 : 1;
                        for (let q = 0, m = 2 + ((r() * 2) | 0); q < m; q++) { bx += lado * dy * (0.5 + 0.5 * r()); by += dy * (0.6 + 0.4 * r()); t.lineTo(bx, by); }
                        t.moveTo(x, y);
                    }
                }
            }
            return [t];
        });
        const a = ctx.globalAlpha;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = c2;
        ctx.globalAlpha = a * 0.35; ctx.lineWidth = u * 0.22; ctx.stroke(rayos);
        ctx.globalAlpha = a * 0.7; ctx.lineWidth = u * 0.11; ctx.stroke(rayos);
        ctx.globalAlpha = a; ctx.strokeStyle = c1; ctx.lineWidth = Math.max(0.4, u * 0.045); ctx.stroke(rayos);
    }

    // Tigre: el pelaje (secundario) con rayas onduladas que se afinan en las puntas (color), algunas con una horqueta
    function tigre(ctx, c, s, L, c1, c2) {
        const u = Math.max(s * 1.8, L / 24), sem = semillaDe(c);
        const [rayas] = guardado(`tigre|${sem}|${u}|${L}`, () => {
            const t = trazoSvg(), filas = Math.ceil(L / u) + 1, ancho = L + u;
            for (let j = -filas; j <= filas; j++) {
                const r = azar(sem, j, 3), base = j * u + (r() - 0.5) * u * 0.3, fase = r() * 6.3, w = Math.PI * 2 / (u * (2.5 + 2 * r()));
                const onda = x => base + u * 0.28 * Math.sin(x * w + fase);
                for (let x = -ancho - u * 2 * r(); x < ancho;) {
                    const largo = u * (1.6 + 2.8 * r()), grueso = u * (0.14 + 0.14 * r());
                    raya(t, x, largo, grueso, onda);
                    if (r() < 0.35) { // horqueta: una raya más corta que se abre hacia un lado
                        const x0 = x + largo * (0.25 + 0.3 * r()), lado = r() < 0.5 ? -0.5 : 0.5;
                        raya(t, x0, largo * 0.45, grueso * 0.7, xx => onda(xx) + lado * (xx - x0));
                    }
                    x += largo + u * (0.3 + 1.2 * r());
                }
            }
            return [t];
        });
        ctx.fillStyle = c2; ctx.fillRect(-L, -L, 2 * L, 2 * L);
        ctx.fillStyle = c1; rellenar(ctx, rayas);
    }
    function raya(t, x0, largo, grueso, centro) { // a lo largo de x, más gruesa hacia el comienzo y en punta en los dos extremos
        const m = 10, arriba = [], abajo = [];
        for (let q = 0; q <= m; q++) {
            const v = q / m, x = x0 + v * largo, y = centro(x), g = grueso * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.75)), 0.7);
            arriba.push([x, y - g]); abajo.push([x, y + g]);
        }
        arriba.concat(abajo.reverse()).forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y)));
        t.closePath();
    }

    // Fuego: filas de llamas que suben, cada una (secundario) con su centro más claro (color)
    function fuego(ctx, c, s, L, c1, c2) {
        const u = Math.max(s, L / 20), p = u * 2.6, sem = semillaDe(c);
        const [fuera, dentro] = guardado(`fuego|${sem}|${u}|${L}`, () => {
            const t = trazoSvg(), d = trazoSvg(), filas = Math.ceil(L / p) + 2, ancho = L + 2 * u;
            for (let j = -filas; j <= filas; j++) {
                const r = azar(sem, j, 5), yb = j * p;
                // la brasa de abajo une las bases de las llamas (sin ella se veían triángulos de la camiseta entre una y otra)
                t.moveTo(-ancho, yb - u * 0.3); t.lineTo(ancho, yb - u * 0.3); t.lineTo(ancho, yb + u * 0.45); t.lineTo(-ancho, yb + u * 0.45); t.closePath();
                for (let x = -ancho - u * r(); x < ancho;) {
                    // más bajas que la separación entre filas: entre las puntas se ve la camiseta (con más altas solo quedaban triangulitos)
                    const w = u * (0.7 + 0.6 * r()), h = p * (0.6 + 0.45 * r()), inclina = (r() - 0.5) * w * 2;
                    llama(t, x, yb, w, h, inclina);
                    llama(d, x + inclina * 0.1, yb, w * 0.5, h * (0.45 + 0.15 * r()), inclina * 0.5);
                    x += w * (1 + 0.4 * r());
                }
            }
            return [t, d];
        });
        ctx.fillStyle = c2; rellenar(ctx, fuera);
        ctx.fillStyle = c1; rellenar(ctx, dentro);
    }
    function llama(t, x, yb, w, h, inclina) { // base en (x, yb) y la punta arriba, corrida "inclina"
        const px = x + inclina, py = yb - h;
        t.moveTo(x - w, yb);
        t.quadraticCurveTo(x - w * 1.15, yb - h * 0.45, x - w * 0.35 + inclina * 0.5, yb - h * 0.7);
        t.quadraticCurveTo(px - w * 0.1, py + h * 0.12, px, py);
        t.quadraticCurveTo(x + w * 0.55 + inclina * 0.6, yb - h * 0.55, x + w * 0.85, yb - h * 0.3);
        t.quadraticCurveTo(x + w * 1.1, yb - h * 0.12, x + w, yb);
        t.quadraticCurveTo(x, yb + w * 0.5, x - w, yb);
        t.closePath();
    }

    // Manchado: manchas suaves de muchos tamaños al azar (como un dálmata o una vaca), casi todas en el color y algunas en el secundario
    function manchado(ctx, c, s, L, c1, c2) {
        const u = Math.max(s * 1.6, L / 30), sem = semillaDe(c), dens = Math.max(0, Math.min(1, num(c.densidad, 0.6)));
        const [a, b] = guardado(`manchado|${sem}|${dens}|${u}|${L}`, () => {
            const t = [trazoSvg(), trazoSvg()], n = Math.ceil(L / u) + 1;
            for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
                const r = azar(sem, i, j);
                if (r() > dens) continue;
                const tr = t[r() < 0.75 ? 0 : 1], x = (i + r()) * u, y = (j + r()) * u, g = r() * Math.PI * 2;
                const tam = u * (0.22 + 0.45 * r() * r()) * (r() < 0.15 ? 1.9 : 1); // de vez en cuando una grande
                piedra(tr, r, tam, x, y, Math.cos(g), Math.sin(g), 0.55 + 0.45 * r(), true);
                if (r() < 0.4) { // una manchita al lado
                    const ga = r() * Math.PI * 2, dd = tam * (1.1 + 0.6 * r());
                    piedra(tr, r, tam * (0.25 + 0.2 * r()), x + Math.cos(ga) * dd, y + Math.sin(ga) * dd, 1, 0, 1, true);
                }
            }
            return t;
        });
        ctx.fillStyle = c1; rellenar(ctx, a);
        ctx.fillStyle = c2; rellenar(ctx, b);
    }

    // Borroso: manchas desenfocadas de los dos colores que se desvanecen hacia el borde y se funden con las vecinas
    function borroso(ctx, c, s, L, c1, c2) {
        const u = Math.max(s * 2.4, L / 16), sem = semillaDe(c), n = Math.ceil(L / u) + 1;
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
            const r = azar(sem, i, j), x = (i + r()) * u, y = (j + r()) * u, R = u * (0.7 + 0.6 * r()), col = r() < 0.5 ? c1 : c2;
            const g = ctx.createRadialGradient(x, y, 0, x, y, R);
            g.addColorStop(0, col); g.addColorStop(0.35, col); g.addColorStop(1, col.slice(0, 7) + '00');
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
        }
    }

    function imagen(ctx, c, img) {
        if (!img || !img.width || !img.height) return;
        const k = 40 / Math.max(img.width, img.height);
        const w = img.width * k, h = img.height * k;
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
    }

    // Capas recortadas al círculo del jugador. imagenes: Map(src -> imagen ya decodificada)
    function capas(ctx, kit, imagenes) {
        const lista = kit && Array.isArray(kit.capas) ? kit.capas : [];
        if (!lista.length) return;
        ctx.save();
        ctx.beginPath();
        ctx.arc(32, 32, 32, 0, Math.PI * 2);
        ctx.clip();
        for (const c of lista) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, num(c.opacidad, 1)));
            if (c.tipo === 'patron') {
                ctx.translate(32, 32);
                ctx.rotate(rad(c.rot));
                patron(ctx, c);
            } else {
                ctx.translate(32 + num(c.x, 0), 32 + num(c.y, 0));
                ctx.rotate(rad(c.rot));
                if (c.espejoX || c.espejoY) ctx.scale(c.espejoX ? -1 : 1, c.espejoY ? -1 : 1);
                const e = num(c.escala, 1);
                if (c.tipo === 'figura') figura(ctx, c, e);
                else if (c.tipo === 'imagen') { ctx.scale(e, e); imagen(ctx, c, imagenes && imagenes.get(c.src)); }
            }
            ctx.restore();
        }
        ctx.restore();
    }

    // Un emoji se ve siempre igual, como lo dibuja HaxBall: no le aplican la fuente, el tamaño, la posición, el borde ni el brillo del diseño
    // Para buscar salas: "juegan" encuentra "ᴊᴜᴇɢᴀɴ". Sin mayúsculas, tildes ni letras decorativas.
    const VERSALITAS = { ᴀ: 'a', ʙ: 'b', ᴄ: 'c', ᴅ: 'd', ᴇ: 'e', ꜰ: 'f', ɢ: 'g', ʜ: 'h', ɪ: 'i', ᴊ: 'j', ᴋ: 'k', ʟ: 'l', ᴍ: 'm', ɴ: 'n', ᴏ: 'o', ᴘ: 'p', ǫ: 'q', ʀ: 'r', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ʏ: 'y', ᴢ: 'z' };
    const buscable = texto => String(texto).replace(/[ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ]/g, c => VERSALITAS[c]).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();

    // Código de sala de un enlace de HaxBall (play?c=CODIGO, &p=1 si tiene clave) o del código solo. null si no lo es.
    function codigoDeEnlace(texto) {
        const t = String(texto).trim();
        if (/^[\w-]{6,40}$/.test(t)) return { c: t, p: false };
        const m = /^(?:https?:\/\/)?(?:www\.)?haxball\.com\/play\/?\?(\S+)$/i.exec(t);
        const q = m && new URLSearchParams(m[1]), c = q && q.get('c');
        return c && /^[\w-]{6,40}$/.test(c) ? { c, p: q.has('p') } : null;
    }

    const esEmoji = avatar => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(avatar);

    // Fuente del n\u00FAmero o de una capa de texto: la del equipo manda; la de Google o la de la lista quedan de respaldo
    // (un programa o el visor sin ese archivo las usan)
    function fuenteDe(t) {
        const fg = FUENTE_GOOGLE.test(t.fuenteGoogle || '') ? t.fuenteGoogle : '';
        const base = fg ? { css: `'${fg}',sans-serif`, peso: '400', ajuste: 1 } : (FUENTES[t.fuente] || FUENTES.clasica);
        const fa = CLAVE_FUENTE.test(t.fuenteArchivo || '') ? t.fuenteArchivo : '';
        return fa ? { css: `'TH ${fa}',${base.css}`, peso: base.peso, ajuste: 1 } : base;
    }

    // Lo que lleva fuente en un dise\u00F1o: el n\u00FAmero y las capas de texto (figura, patr\u00F3n o relleno). El motor carga sus fuentes.
    function letrasDe(kit) {
        const capas = (kit && Array.isArray(kit.capas) ? kit.capas : []).flatMap(c => [c, c && c.relleno])
            .filter(c => c && (c.forma === 'texto' || c.patron === 'texto'));
        return kit && kit.texto ? [kit.texto, ...capas] : capas;
    }

    // Texto del avatar. escalaSombra: el blur no sigue la transformación del contexto.
    function texto(ctx, t, avatar, escalaSombra) {
        if (!t || avatar == null || avatar === '') return;
        if (esEmoji(avatar)) { textoHaxball(ctx, t.color, avatar); return; }
        const f = fuenteDe(t);
        const px = Math.max(4, Math.round(num(t.tamano, 24) * f.ajuste));
        ctx.save();
        ctx.font = `${f.peso} ${px}px ${f.css}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round';
        const y = 32 + px * 0.35 + num(t.y, 0);
        if (num(t.glow, 0) > 0) {
            ctx.shadowColor = hex(t.colorGlow);
            ctx.shadowBlur = num(t.glow, 0) * (escalaSombra || 1);
        }
        if (num(t.borde, 0) > 0) {
            ctx.lineWidth = num(t.borde, 0);
            ctx.strokeStyle = hex(t.colorBorde);
            ctx.strokeText(avatar, 32, y);
            ctx.shadowBlur = 0;
        }
        ctx.fillStyle = hex(t.color);
        ctx.fillText(avatar, 32, y);
        ctx.restore();
    }

    // Texto tal como lo pinta HaxBall (para kits sin texto propio o para restaurar el original)
    function textoHaxball(ctx, colorTexto, avatar) {
        if (avatar == null || avatar === '') return;
        ctx.save();
        ctx.fillStyle = hex(colorTexto);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.font = "900 34px 'Arial Black','Arial Bold',Gadget,sans-serif";
        ctx.fillText(avatar, 32, 44);
        ctx.restore();
    }

    // Camiseta completa en 64×64 (vista previa del Taller). ctx ya escalado si se quiere más grande.
    function renderizar(ctx, kit, opciones) {
        const o = opciones || {};
        const firma = kit && kit.asignacion ? kit.asignacion.firma : null;
        ctx.save();
        ctx.beginPath();
        ctx.arc(32, 32, 32, 0, Math.PI * 2);
        ctx.clip();
        base(ctx, firma);
        capas(ctx, kit, o.imagenes);
        if (kit && kit.texto) texto(ctx, kit.texto, o.avatar, o.escalaSombra);
        else textoHaxball(ctx, firma ? firma.texto : 'FFFFFF', o.avatar);
        ctx.restore();
    }

    function lienzo(w, h) {
        if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
    }

    // Solo las capas (sin franjas ni texto) en un lienzo de 64×64: es lo que cachea el motor
    function lienzoCapas(kit, imagenes) {
        const c = lienzo(64, 64);
        capas(c.getContext('2d', { willReadFrequently: true }), kit, imagenes); // sin GPU: leerla desde otro lienzo sin GPU trabaría el juego
        return c;
    }

    // Decodifica las imágenes de un kit. Nunca rechaza: una imagen rota simplemente no se dibuja.
    function cargarImagenes(kit, previas) {
        const mapa = new Map();
        const srcs = (kit && kit.capas || []).filter(c => c.tipo === 'imagen' && typeof c.src === 'string').map(c => c.src);
        return Promise.all(srcs.map(src => {
            if (previas && previas.has(src)) { mapa.set(src, previas.get(src)); return null; }
            const img = new Image();
            img.src = src;
            return img.decode().then(() => mapa.set(src, img)).catch(() => null);
        })).then(() => mapa);
    }

    // Carga una familia de Google Fonts en el documento. Resuelve true si existe y quedó lista.
    const fuentesPedidas = new Map();
    function cargarFuenteGoogle(doc, familia) {
        if (!FUENTE_GOOGLE.test(familia || '')) return Promise.resolve(false);
        if (fuentesPedidas.has(familia)) return fuentesPedidas.get(familia);
        const p = new Promise(resolve => {
            const link = doc.createElement('link');
            link.rel = 'stylesheet';
            link.href = 'https://fonts.googleapis.com/css2?family=' + familia.replace(/ /g, '+') + '&display=swap';
            link.onload = () => doc.fonts.load(`400 34px '${familia}'`).then(l => resolve(l.length > 0), () => resolve(false));
            link.onerror = () => { link.remove(); fuentesPedidas.delete(familia); resolve(false); }; // familia inexistente: Google responde 400
            (doc.head || doc.documentElement).appendChild(link);
        });
        fuentesPedidas.set(familia, p);
        return p;
    }

    // Carga la fuente de un equipo como 'TH <clave>'. origen: su URL (carcasa) o sus bytes (motor). nueva = reemplaza la
    // que ya estaba cargada (el Taller la acaba de cambiar). Resuelve la fuente lista o null.
    const fuentesArchivo = new Map();
    function cargarFuenteArchivo(doc, clave, origen, nueva) {
        if (!CLAVE_FUENTE.test(clave || '')) return Promise.resolve(null);
        if (nueva && fuentesArchivo.has(clave)) {
            fuentesArchivo.get(clave).then(vieja => { if (vieja) doc.fonts.delete(vieja); });
            fuentesArchivo.delete(clave);
        }
        if (!fuentesArchivo.has(clave)) {
            let p;
            try {
                // Rango de pesos: con "bold" no se inventa una negrita encima de la fuente del equipo
                const cara = new doc.defaultView.FontFace('TH ' + clave, typeof origen === 'string' ? `url("${encodeURI(origen)}")` : origen, { weight: '100 900' });
                p = cara.load().then(c => { doc.fonts.add(c); return c; });
            } catch (e) { p = Promise.reject(e); }
            fuentesArchivo.set(clave, p.catch(() => { fuentesArchivo.delete(clave); return null; }));
        }
        return fuentesArchivo.get(clave);
    }

    // Reconstruye cada kit campo a campo con los límites del formato (CLAUDE.md 4.6). main.js lo aplica al
    // leer y al escribir kits.json: lo que va en el instalador nunca trae campos sueltos ni valores fuera de rango.
    const IMG_PREFIJOS = ['data:image/png;base64,', 'data:image/webp;base64,', 'data:image/jpeg;base64,'];
    // Diseños en kits.json (también el tope del Taller). Sin imágenes pesan ~2 KB cada uno; con 60 se llenó en noviembre de 2026
    const MAX_KITS = 200;
    function sanear(lista) {
        const str = (v, n) => String(v ?? '').slice(0, n);
        const nm = (v, min, max, def) => { const n = (typeof v === 'number' || typeof v === 'string') && v !== '' ? Number(v) : NaN; return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
        const color = (v, def) => { const c = typeof v === 'string' ? v.replace(/^#/, '') : ''; return /^[0-9A-F]{6}$/i.test(c) ? c.toUpperCase() : def; };
        // Capas y texto aceptan transparencia (RRGGBBAA); AA = FF se guarda sin ella
        const colorA = (v, def) => { const c = typeof v === 'string' ? v.replace(/^#/, '') : ''; return COLOR.test(c) ? c.toUpperCase().replace(/^(.{6})FF$/, '$1') : def; };
        const opcion = (v, opciones) => opciones.includes(v) ? v : opciones[0];
        const pos = c => ({ x: nm(c.x, -48, 48, 0), y: nm(c.y, -48, 48, 0), escala: nm(c.escala, 0.1, 4, 1), rot: nm(c.rot, -360, 360, 0), opacidad: nm(c.opacidad, 0, 1, 1), espejoX: c.espejoX === true, espejoY: c.espejoY === true });
        const imagenOk = s => typeof s === 'string' && s.length <= 350000 &&
            IMG_PREFIJOS.some(p => s.startsWith(p)) && /^[A-Za-z0-9+/=]+$/.test(s.slice(s.indexOf(',') + 1));
        const fuenteK = t => ({
            fuente: opcion(t.fuente, Object.keys(FUENTES)),
            fuenteGoogle: typeof t.fuenteGoogle === 'string' && FUENTE_GOOGLE.test(t.fuenteGoogle.trim()) ? t.fuenteGoogle.trim() : '',
            fuenteArchivo: typeof t.fuenteArchivo === 'string' && CLAVE_FUENTE.test(t.fuenteArchivo) ? t.fuenteArchivo : ''
        });
        // Capa de texto: lo escrito (sin caracteres de control, hasta MAX_CONTENIDO letras) y su fuente
        const letra = c => Object.assign({ contenido: Array.from(str(c.contenido, 200).replace(/[\u0000-\u001f\u007f]/g, '')).slice(0, MAX_CONTENIDO).join('') }, fuenteK(c));
        const relleno = c => {
            if (!c || typeof c !== 'object' || !PATRONES[c.patron]) return null;
            const r = { patron: c.patron, color: colorA(c.color, 'FFFFFF'), color2: colorA(c.color2, 'FFFFFF'),
                        opacidad: nm(c.opacidad, 0, 1, 1), escala: nm(c.escala, 0.25, 4, 1), rot: nm(c.rot, -360, 360, 0) };
            if (CON_COLORES.includes(c.patron)) {
                const cols = (Array.isArray(c.colores) ? c.colores : []).map(x => colorA(x, null)).filter(Boolean).slice(0, MAX_COLORES_DEGRADADO);
                r.colores = cols.length >= 2 ? cols : [r.color, r.color2];
            }
            if (c.patron === 'degradado') {
                r.estilo = opcion(c.estilo, Object.keys(ESTILOS_DEGRADADO));
                r.intensidad = nm(c.intensidad, 0, 1, 1);
            }
            if (CON_SEMILLA.includes(c.patron)) r.semilla = Math.round(nm(c.semilla, 0, 999999, 1));
            if (CON_DENSIDAD.includes(c.patron)) r.densidad = nm(c.densidad, 0.05, 1, 0.6);
            if (c.patron === 'texto') Object.assign(r, letra(c));
            return r;
        };
        const punto = q => (q && typeof q === 'object') ? { x: nm(q.x, -64, 64, 0), y: nm(q.y, -64, 64, 0), curva: nm(q.curva, 0, 1, 0), radio: nm(q.radio, 0, 16, 0) } : null;
        const capa = c => {
            if (!c || typeof c !== 'object') return null;
            if (c.tipo === 'figura' && FORMAS[c.forma]) {
                const f = { tipo: 'figura', forma: c.forma, ...pos(c), color: colorA(c.color, 'FFFFFF'),
                            ancho: nm(c.ancho, 0.1, 4, 1), alto: nm(c.alto, 0.1, 4, 1), grosor: nm(c.grosor, 0.2, 4, 1),
                            borde: nm(c.borde, 0, 8, 0), colorBorde: colorA(c.colorBorde, '000000'), radio: nm(c.radio, 0, 32, 0),
                            relleno: relleno(c.relleno) };
                if (c.forma === 'vector') {
                    f.puntos = (Array.isArray(c.puntos) ? c.puntos : []).map(punto).filter(Boolean).slice(0, MAX_PUNTOS);
                    if (f.puntos.length < 3) return null;
                }
                if (c.forma === 'texto') Object.assign(f, letra(c), { relleno: null }); // el texto no lleva relleno
                return f;
            }
            if (c.tipo === 'patron') { const r = relleno(c); return r && Object.assign({ tipo: 'patron' }, r); }
            if (c.tipo === 'imagen' && imagenOk(c.src)) return { tipo: 'imagen', src: c.src, ...pos(c) };
            return null;
        };
        const textoK = t => (!t || typeof t !== 'object') ? null : {
            ...fuenteK(t),
            color: colorA(t.color, 'FFFFFF'), tamano: nm(t.tamano, 10, 52, 24),
            y: nm(t.y, -20, 20, 0), borde: nm(t.borde, 0, 8, 0), colorBorde: colorA(t.colorBorde, '000000'),
            glow: nm(t.glow, 0, 24, 0), colorGlow: colorA(t.colorGlow, 'FFFFFF')
        };

        const ids = new Set();
        const kits = [];
        (Array.isArray(lista) ? lista : []).forEach((k, i) => {
            if (kits.length >= MAX_KITS || !k || typeof k !== 'object') return;
            const a = (k.asignacion && typeof k.asignacion === 'object') ? k.asignacion : {};
            const f = (a.firma && typeof a.firma === 'object') ? a.firma : {};
            const colores = (Array.isArray(f.colores) ? f.colores : []).map(c => color(c, null)).filter(Boolean).slice(0, 3);
            if (!colores.length) return;
            const id = (typeof k.id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(k.id)) ? k.id : 'k_' + Date.now().toString(36) + i;
            if (ids.has(id)) return;
            ids.add(id);
            kits.push({
                id,
                nombre: str(k.nombre, 60),
                activo: k.activo === true,
                asignacion: {
                    tipo: opcion(a.tipo, ['local', 'visita', 'especifica']),
                    uniforme: opcion(a.uniforme, ['', 'local', 'visita', 'tercera', 'entreno']),
                    equipo: str(a.equipo, 40),
                    salas: [...new Set((Array.isArray(a.salas) ? a.salas : []).filter(s => SALAS[s]))],
                    firma: { angulo: ((Math.round(nm(f.angulo, -1e6, 1e6, 0)) % 360) + 360) % 360, texto: color(f.texto, 'FFFFFF'), colores }
                },
                capas: (Array.isArray(k.capas) ? k.capas : []).map(capa).filter(Boolean).slice(0, 20),
                texto: textoK(k.texto)
            });
        });
        return kits;
    }

    /* ---------- Marcador: lo usan el motor (en la sala), el editor de posiciones (carcasa) y el visor de la web ---------- */
    // Abreviatura del marcador, del menú de la sala, del ranking, de los clips y del visor. Manda la del equipo en la lista de
    // la sala (abr de KIT_COLORS de bot.js y de EQUIPOS_DATABASE de express, en equipos.js): la misma que usan JT, RF y
    // ToroMatch en sus anuncios. Un equipo sin ella (salas ajenas, equipos anunciados) sigue la regla del owner (noviembre
    // de 2026), máximo 3 letras, sin "de", "la" ni "del", sin puntos, signos ni tildes (la Ñ queda): una palabra = sus 3
    // primeras letras ("Everton" EVE); dos = la primera letra de la primera y las 2 primeras de la segunda ("Real Madrid"
    // RMA); tres = la primera de cada una ("D. Santa Cruz" DSC); más de tres = la primera de la primera, de la segunda y de
    // la última ("Real Club Deportivo Espanyol" RCE).
    // grupos: los de equipos.js (el motor los recibe en cfg; la carcasa y el visor tienen TORO_EQUIPOS).
    function codigoDe(nombre, grupos) {
        for (const g of grupos || raiz.TORO_EQUIPOS || []) {
            const e = g && Array.isArray(g.equipos) && g.equipos.find(x => x.nombre === nombre && x.abr);
            if (e) return e.abr;
        }
        const p = String(nombre || '').normalize('NFD').replace(/[̀-̂̄-ͯ]/g, '').normalize('NFC')
            .split(/\s+/).filter(x => !/^(de|la|del)$/i.test(x))
            .map(x => x.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
        const c = p.length === 1 ? p[0].slice(0, 3) : p.length === 2 ? p[0][0] + p[1].slice(0, 2)
            : p.length === 3 ? p[0][0] + p[1][0] + p[2][0] : p.length ? p[0][0] + p[1][0] + p[p.length - 1][0] : '';
        return c.toUpperCase();
    }

    // Nombre del equipo de cada firma según grupos de equipos.js; null si no aparece o dos equipos tienen esos colores.
    // Si un grupo tiene a ambos equipos, se busca solo ahí: dos listas de una sala repiten colores entre sí.
    function equiposDeFirmas(grupos, firmas) {
        const nombresEn = (grupo, obs) => {
            const nombres = new Set();
            for (const e of grupo.equipos) {
                for (const u of Object.values(e.uniformes)) if (coincideFirma(u, obs)) nombres.add(e.nombre);
            }
            return nombres;
        };
        const conAmbos = grupos.filter(g => firmas.every(f => f && nombresEn(g, f).size));
        const donde = conAmbos.length ? conAmbos : grupos;
        return firmas.map(f => {
            if (!f) return null;
            const nombres = new Set();
            for (const g of donde) nombresEn(g, f).forEach(n => nombres.add(n));
            return nombres.size === 1 ? [...nombres][0] : null;
        });
    }

    // Clima de un partido (programa): cada programa sortea el suyo. Normal 75 % (soleado 70 %, nublado 30 %), lluvia 24 % con
    // intensidad 1..100 (desde 90, un 10 % es tormenta) y nieve 1 %. preload.js lo dibuja; la carcasa pone su sonido.
    function sortearClima(azar = Math.random) {
        const r = azar();
        if (r < 0.75) return { tipo: azar() < 0.7 ? 'soleado' : 'nublado', intensidad: 0 };
        if (r >= 0.99) return { tipo: 'nieve', intensidad: 0 };
        const intensidad = 1 + Math.min(99, Math.floor(azar() * 100));
        return { tipo: intensidad >= 90 && azar() < 0.1 ? 'tormenta' : 'lluvia', intensidad };
    }

    // Carpeta de sonidos/clima/ que le toca a un clima, o null si no suena
    function sonidoClima(c) {
        if (!c || (c.tipo !== 'lluvia' && c.tipo !== 'tormenta')) return null;
        if (c.tipo === 'tormenta') return 'tormenta';
        return c.intensidad >= 90 ? 'lluvia-potente' : c.intensidad >= 60 ? 'lluvia-fuerte' : c.intensidad >= 30 ? 'lluvia-normal' : 'lluvia-leve';
    }

    // FPS automático (programa, config.fpsMax -2): en partido corre sin límite, como Ilimitados (motor.js), y solo cambia la
    // calidad visual. Una medición de ~2 s del motor: p95 = ms que tarda en dibujarse el 95 % de los cuadros; vistos = cuadros
    // por segundo que recibió la pantalla. Si la pantalla no recibe el 90 % de sus cuadros dos mediciones seguidas, baja un
    // escalón (1 menos partículas, 2 lienzos de la hinchada a 15 FPS, 3 sin clima ni papel picado) y vuelve de a uno tras 5
    // mediciones con el 98 % de los cuadros y el p95 bajo el 60 % del cuadro. Antes además subía y bajaba un límite de FPS
    // (2x, 3x, 4x la pantalla): el limitador por software daba menos FPS que Ilimitados (432 de límite, ~341 reales); se quitó.
    function pasoFpsAuto(e, { hz, p95, vistos }) {
        const s = Object.assign({ calidad: 0, malas: 0, buenas: 0 }, e);
        s.malas = vistos < hz * 0.9 ? s.malas + 1 : 0;
        s.buenas = s.calidad > 0 && vistos >= hz * 0.98 && p95 < 1000 / hz * 0.6 ? s.buenas + 1 : 0;
        if (s.malas >= 2 && s.calidad < 3) Object.assign(s, { calidad: s.calidad + 1, malas: 0 });
        else if (s.buenas >= 5) Object.assign(s, { calidad: s.calidad - 1, buenas: 0 });
        return s;
    }

    // Impacto de un gol para su sonido (programa): 'bajo' (sin sonido), 'alto' o 'medio'. goles: el marcador ya con el gol;
    // eq: quien anotó (0 rojo, 1 azul); segundos y limite del reloj (limite 0 = sin dato); limiteGoles: el de HaxBall
    // (0 = sin límite); oro: alargue de HaxBall (gol de oro).
    // Bajo: el que anota queda 3 o más abajo, o se pone 6 o más arriba (manda sobre alto: un 7-0 que cierra el partido no es dramático).
    // Alto: gol de oro, el gol que llega al límite (matchpoint) o queda 0, 1 o 2 arriba con el 85 % del tiempo jugado.
    function impactoGol({ goles, eq, segundos = 0, limite = 0, limiteGoles = 0, oro = false }) {
        const dif = goles[eq] - goles[1 - eq];
        if (dif <= -3 || dif >= 6) return 'bajo';
        if (oro || (limiteGoles > 0 && goles[eq] >= limiteGoles) || (dif >= 0 && dif <= 2 && limite > 0 && segundos >= limite * 0.85)) return 'alto';
        return 'medio';
    }

    // Fecha de la valla de ToroMatch del estadio (programa): customDate de GET /api/toromatch/data ("08/11/2026 21:00", hora de
    // Chile). '¡HOY!' si es hoy en Chile (la regla del "¡HOY!" de index.html), 'DD/MM' si es más adelante, '' sin fecha o ya pasada.
    function textoToroMatch(customDate, ahora = Date.now()) {
        const m = typeof customDate === 'string' && customDate.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (!m) return '';
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' })
            .formatToParts(ahora).map(x => [x.type, x.value]));
        const dd = m[1].padStart(2, '0'), mm = m[2].padStart(2, '0'), fecha = `${m[3]}-${mm}-${dd}`, hoy = `${p.year}-${p.month}-${p.day}`;
        return fecha === hoy ? '¡HOY!' : fecha > hoy ? `${dd}/${mm}` : '';
    }

    // Ranking del partido (programa, tecla Tab): jugadores de /api/sala-jugadores con st (el partido les vale) y en un equipo.
    // Orden: puntos > goles > asistencias > atajadas > tiros > % de pases > % de tiros al arco > numericId más bajo.
    // pases y punteria: 0..100, o null sin intentos (se ordena como 0).
    function ordenRanking(jugadores) {
        const pct = (a, b) => (a + b > 0 ? Math.round(a * 100 / (a + b)) : null);
        return (Array.isArray(jugadores) ? jugadores : [])
            .filter(j => j && j.st && (j.team === 1 || j.team === 2))
            .map(j => Object.assign({}, j, { tiros: j.st.ta + j.st.te, pases: pct(j.st.pc, j.st.pp), punteria: pct(j.st.ta, j.st.te) }))
            .sort((x, y) => (y.st.p - x.st.p) || (y.st.g - x.st.g) || (y.st.a - x.st.a) || (y.st.at - x.st.at) || (y.tiros - x.tiros) ||
                ((y.pases || 0) - (x.pases || 0)) || ((y.punteria || 0) - (x.punteria || 0)) || ((x.numericId || Infinity) - (y.numericId || Infinity)));
    }

    // escudos/<archivo>.png vale para el equipo aunque cambien mayúsculas, tildes, espacios o puntos
    const claveEscudo = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const SILUETA_ESCUDO = 'M32 2C25 8 15 11 6 12C5 34 12 52 32 62C52 52 59 34 58 12C49 11 39 8 32 2Z';
    const MARCADOR_CSS = `
.toro-mc { position: absolute; z-index: 2; display: flex; align-items: flex-start; gap: 10px; padding: 8px; color: #fff; line-height: 1;
    pointer-events: none; user-select: none; font-family: 'Anton', Impact, 'Arial Narrow', sans-serif; font-weight: 400; transition: opacity 0.18s ease; }
.toro-mc { opacity: var(--toro-op, 1); }
.toro-mc.tapado { opacity: calc(var(--toro-op, 1) * 0.28); }
.toro-mc-logo { width: 58px; height: 58px; border-radius: 50%; flex-shrink: 0; }
.toro-mc-bloque { display: flex; flex-direction: column; align-items: center; }
.toro-mc-caja { position: relative; z-index: 1; display: grid; align-items: center; background: rgba(50, 103, 113, 0.97); border-radius: 12px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3); }
.toro-mc-eq { display: contents; }
.toro-mc-esc { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; }
.toro-mc-esc > * { width: 100%; height: 100%; object-fit: contain; display: block; }
.toro-mc-cod { font-size: 28px; letter-spacing: 0.5px; white-space: nowrap; }
.toro-mc-num { font-size: 32px; text-align: center; }
.toro-mc-reloj { box-sizing: border-box; display: flex; align-items: center; justify-content: center; overflow: hidden; white-space: nowrap; background: #2A555D; font-size: 24px; padding: 3px 16px 5px; border-radius: 0 0 11px 11px; }
.toro-mc-hora { display: flex; }
.toro-mc-hora.alerta { color: #FF8725; }
.toro-mc-extra { display: none; align-items: center; color: #E6C183; margin-left: 10px; }
.toro-mc-reloj.con-extra .toro-mc-extra { display: flex; }
.toro-mc-extra svg { width: 1.25em; height: 0.72em; margin-left: 2px; }
.toro-mc.larga .toro-mc-caja { grid-template-columns: auto auto minmax(26px, auto) auto minmax(26px, auto) auto auto; column-gap: 10px; padding: 6px 14px; }
.toro-mc.larga .rojo .toro-mc-esc { grid-column: 1; }
.toro-mc.larga .rojo .toro-mc-cod { grid-column: 2; margin-right: 8px; }
.toro-mc.larga .rojo .toro-mc-num { grid-column: 3; }
.toro-mc.larga .toro-mc-sep { grid-column: 4; grid-row: 1; font-size: 26px; }
.toro-mc.larga .toro-mc-sep::before { content: '-'; }
.toro-mc.larga .azul .toro-mc-num { grid-column: 5; }
.toro-mc.larga .azul .toro-mc-cod { grid-column: 6; margin-left: 8px; }
.toro-mc.larga .azul .toro-mc-esc { grid-column: 7; }
.toro-mc.larga .toro-mc-eq > * { grid-row: 1; }
.toro-mc.vertical { align-items: center; }
.toro-mc.vertical .toro-mc-bloque { flex-direction: row; align-items: stretch; }
.toro-mc.vertical .toro-mc-caja { grid-template-columns: auto minmax(42px, auto) 4px minmax(24px, auto); gap: 6px 10px; padding: 8px 12px; }
.toro-mc.vertical .rojo > * { grid-row: 1; }
.toro-mc.vertical .azul > * { grid-row: 2; }
.toro-mc.vertical .toro-mc-esc { grid-column: 1; }
.toro-mc.vertical .toro-mc-cod { grid-column: 2; }
.toro-mc.vertical .toro-mc-num { grid-column: 4; }
.toro-mc.vertical .toro-mc-sep { grid-column: 3; grid-row: 1 / 3; align-self: stretch; background: #2A555D; border-radius: 2px; }
.toro-mc.vertical .toro-mc-reloj { flex-direction: column; min-width: 80px; margin-left: -12px; padding: 6px 12px 6px 24px; border-radius: 0 12px 12px 0; font-size: 38px; }
.toro-mc.vertical .toro-mc-reloj:not(.con-extra) .toro-mc-hora { flex-direction: column; align-items: center; gap: 4px; }
.toro-mc.vertical .toro-mc-reloj.con-extra { font-size: 28px; gap: 8px; }
.toro-mc.vertical .toro-mc-extra { margin-left: 0; }
.toro-mc-npen { display: none; margin-left: 6px; }
.toro-mc-penales { display: none; box-sizing: border-box; flex-direction: column; background: #2A555D; }
.toro-mc.en-tanda .toro-mc-reloj { display: none; }
.toro-mc.en-tanda .toro-mc-penales { display: flex; }
.toro-mc-pfila { display: flex; align-items: center; gap: 10px; }
.toro-mc-pfila .toro-mc-esc { width: 26px; height: 26px; }
.toro-mc-pfila .toro-mc-cod { font-size: 20px; min-width: 34px; }
.toro-mc-pgol { font-size: 20px; }
.toro-mc-puntos { display: flex; gap: 4px; flex: 1; justify-content: center; }
.toro-mc-puntos span { width: 17px; height: 17px; border-radius: 50%; background: #fff; transition: background 0.2s ease; }
.toro-mc-puntos .v { background: #1CC63C; }
.toro-mc-puntos .r { background: #D61818; }
.toro-mc.larga.en-tanda .toro-mc-bloque { align-items: stretch; }
.toro-mc.larga .toro-mc-penales { gap: 5px; margin-top: -12px; padding: 17px 14px 8px; border-radius: 0 0 12px 12px; }
.toro-mc.vertical.en-tanda .toro-mc-npen { display: inline; }
.toro-mc.vertical .toro-mc-penales { gap: 6px; margin-left: -12px; padding: 8px 12px 8px 24px; border-radius: 0 12px 12px 0; }
.toro-mc.vertical .toro-mc-pfila { height: 44px; }
.toro-mc.vertical .toro-mc-pfila .toro-mc-esc, .toro-mc.vertical .toro-mc-pfila .toro-mc-cod, .toro-mc.vertical .toro-mc-pgol { display: none; }
.toro-mc.vertical .toro-mc-puntos span { width: 22px; height: 22px; }
`;

    // Vector: HaxBall fuerza image-rendering: pixelated en todo canvas de .game-state-view
    let idEscudo = 0;
    function pintarEscudo(cont, eq, respaldo) {
        const clave = eq.escudo || JSON.stringify(eq.firma || respaldo);
        if (cont.dataset.clave === clave) return;
        cont.dataset.clave = clave;
        cont.textContent = '';
        if (eq.escudo) {
            const img = cont.ownerDocument.createElement('img');
            img.alt = '';
            img.src = eq.escudo;
            cont.appendChild(img);
            return;
        }
        const firma = eq.firma || respaldo;
        const id = 'toro-esc-' + (++idEscudo);
        // Las franjas giradas se agrandan (64 -> 80) para llegar a las puntas de la silueta, como la textura del jugador
        const ancho = 80 / firma.colores.length;
        const franjas = firma.colores.map((c, i) => `<rect x="${-8 + i * ancho}" y="-8" width="${ancho + 0.3}" height="80" fill="${hex(c)}"/>`).join('');
        cont.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><clipPath id="${id}"><path d="${SILUETA_ESCUDO}"/></clipPath>` +
            `<g clip-path="url(#${id})"><g transform="rotate(${(Number(firma.sd) || 0) * 360 / 256} 32 32)">${franjas}</g></g></svg>`;
    }

    const INFINITO = '+<svg viewBox="0 0 28 16" aria-hidden="true"><path d="M7.5 3a5 5 0 1 0 0 10c5 0 8-10 13-10a5 5 0 1 1 0 10c-5 0-8-10-13-10z" fill="none" stroke="currentColor" stroke-width="4.6"/></svg>';
    const textoAdicion = s => `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

    // datos = { variante: 'larga'|'vertical', rojo: { codigo, firma, escudo }, azul: {...}, goles: [r, a], mm, ss, extra, alerta, tanda }
    // extra: null, segundos de adición o 'inf' (overtime de HaxBall)
    // tanda: null o [fila rojo, fila azul] con { goles, puntos: ['v'|'r'|'b' × 5] }: reemplaza al reloj
    function rectRedondo(g, x, y, w, h, r) {
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
        g.closePath();
    }

    const fotosEscudo = new Map(); // data URL -> imagen (se decodifica una vez)
    function escudoEnLienzo(g, x, y, s, eq, respaldo) {
        if (eq.escudo) {
            let foto = fotosEscudo.get(eq.escudo);
            if (!foto) { foto = new Image(); foto.src = eq.escudo; fotosEscudo.set(eq.escudo, foto); }
            if (foto.complete && foto.naturalWidth) {
                const k = s / Math.max(foto.naturalWidth, foto.naturalHeight), w = foto.naturalWidth * k, h = foto.naturalHeight * k;
                g.drawImage(foto, x + (s - w) / 2, y + (s - h) / 2, w, h);
                return;
            }
        }
        const firma = eq.firma || { sd: 0, colores: [respaldo] };
        g.save();
        g.translate(x, y);
        g.scale(s / 64, s / 64);
        g.clip(new Path2D(SILUETA_ESCUDO));
        g.translate(32, 32);
        g.rotate((Number(firma.sd) || 0) * Math.PI / 128);
        const ancho = 80 / firma.colores.length;
        firma.colores.forEach((c, i) => { g.fillStyle = '#' + c; g.fillRect(-40 + i * ancho, -40, ancho + 0.3, 80); });
        g.restore();
    }

    // El marcador para un video, arriba al centro y con las medidas de MARCADOR_CSS: un clip no puede llevar HTML.
    // M = lo mismo que recibe pintar() de crearMarcador. Lo usan los clips del visor y los del programa.
    function dibujarMarcadorLienzo(g, w, h, M, logo) {
        const u = h / 900;
        const fuente = t => `${t * u}px Anton, Impact, "Arial Narrow", sans-serif`;
        const px = t => t * u;
        g.save();
        g.textBaseline = 'middle';
        g.font = fuente(28);
        const codR = g.measureText(M.rojo.codigo).width, codA = g.measureText(M.azul.codigo).width;
        g.font = fuente(32);
        const numR = Math.max(px(26), g.measureText(String(M.goles[0])).width), numA = Math.max(px(26), g.measureText(String(M.goles[1])).width);
        g.font = fuente(26);
        const sep = g.measureText('-').width;
        const total = px(14) * 2 + px(44) * 2 + codR + codA + numR + numA + sep + px(10) * 6 + px(8) * 2;
        const conLogo = logo && logo.complete && logo.naturalWidth > 0;
        const x0 = Math.round((w - total + (conLogo ? px(68) : 0)) / 2), y0 = Math.round(h * 0.03), cajaH = px(56), cy = y0 + cajaH / 2;
        const centroX = x0 + total / 2;

        if (conLogo) {
            g.save();
            g.beginPath();
            g.arc(x0 - px(39), y0 + px(29), px(29), 0, Math.PI * 2);
            g.clip();
            g.drawImage(logo, x0 - px(68), y0, px(58), px(58));
            g.restore();
        }
        const bajo = (ancho, alto) => { g.fillStyle = '#2A555D'; rectRedondo(g, centroX - ancho / 2, y0 + cajaH - px(12), ancho, alto + px(12), px(11)); g.fill(); };
        if (M.tanda) {
            bajo(total, px(5) * 3 + px(26) * 2 + px(8));
            [[M.rojo, M.tanda[0], 'FF8725'], [M.azul, M.tanda[1], '2380D6']].forEach(([eq, fila, respaldo], i) => {
                const fy = y0 + cajaH + px(5) + i * px(31) + px(13), xi = x0 + px(14);
                escudoEnLienzo(g, xi, fy - px(13), px(26), eq, respaldo);
                g.font = fuente(20); g.fillStyle = '#fff'; g.textAlign = 'left';
                g.fillText(eq.codigo, xi + px(36), fy);
                g.textAlign = 'right';
                g.fillText(`(${fila.goles})`, x0 + total - px(14), fy);
                const px0 = centroX - px(47);
                fila.puntos.forEach((p, j) => {
                    g.fillStyle = p === 'v' ? '#1CC63C' : p === 'r' ? '#D61818' : '#fff';
                    g.beginPath(); g.arc(px0 + j * px(21) + px(8.5), fy, px(8.5), 0, Math.PI * 2); g.fill();
                });
            });
        } else {
            const hora = `${M.mm}:${M.ss}`;
            const extra = M.extra === 'inf' ? '+\u221E' : M.extra !== null ? `+${Math.floor(M.extra / 60)}:${String(M.extra % 60).padStart(2, '0')}` : '';
            g.font = fuente(24);
            const anchoHora = g.measureText(hora).width, anchoExtra = extra ? g.measureText(extra).width + px(10) : 0;
            bajo(anchoHora + anchoExtra + px(32), px(32));
            const ty = y0 + cajaH + px(15);
            let tx = centroX - (anchoHora + anchoExtra) / 2;
            g.textAlign = 'left';
            g.fillStyle = M.alerta ? '#FF8725' : '#fff';
            g.fillText(hora, tx, ty);
            if (extra) { g.fillStyle = '#E6C183'; g.fillText(extra, tx + anchoHora + px(10), ty); }
        }
        g.fillStyle = 'rgba(50, 103, 113, 0.97)';
        rectRedondo(g, x0, y0, total, cajaH, px(12));
        g.fill();
        let x = x0 + px(14);
        escudoEnLienzo(g, x, y0 + px(6), px(44), M.rojo, 'FF8725');
        x += px(54);
        g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = fuente(28); g.fillText(M.rojo.codigo, x, cy);
        x += codR + px(18);
        g.textAlign = 'center'; g.font = fuente(32); g.fillText(String(M.goles[0]), x + numR / 2, cy);
        x += numR + px(10);
        g.font = fuente(26); g.fillText('-', x + sep / 2, cy);
        x += sep + px(10);
        g.font = fuente(32); g.fillText(String(M.goles[1]), x + numA / 2, cy);
        x += numA + px(18);
        g.textAlign = 'left'; g.font = fuente(28); g.fillText(M.azul.codigo, x, cy);
        escudoEnLienzo(g, x + codA + px(10), y0 + px(6), px(44), M.azul, '2380D6');
        g.restore();
    }

    function crearMarcador(doc, logo) {
        const el = doc.createElement('div');
        el.className = 'toro-mc larga';
        el.innerHTML = '<img class="toro-mc-logo" alt=""><div class="toro-mc-bloque"><div class="toro-mc-caja">' +
            ['rojo', 'azul'].map(e => `<div class="toro-mc-eq ${e}"><div class="toro-mc-esc"></div><div class="toro-mc-cod"></div><div class="toro-mc-num"><span class="gol"></span><span class="toro-mc-npen"></span></div></div>`).join('') +
            '<div class="toro-mc-sep"></div></div><div class="toro-mc-reloj"><div class="toro-mc-hora"><span class="mm"></span><span class="ss"></span></div><div class="toro-mc-extra"></div></div><div class="toro-mc-penales">' +
            ['rojo', 'azul'].map(e => `<div class="toro-mc-pfila" data-eq="${e}"><div class="toro-mc-esc"></div><div class="toro-mc-cod"></div><div class="toro-mc-puntos">${'<span></span>'.repeat(5)}</div><div class="toro-mc-pgol"></div></div>`).join('') +
            '</div></div>';
        el.querySelector('.toro-mc-logo').src = logo;
        const $ = s => el.querySelector(s);
        const reloj = $('.toro-mc-reloj'), hora = $('.toro-mc-hora'), extra = $('.toro-mc-extra');
        const equipo = (nombre, eq, gol, respaldo) => {
            pintarEscudo($(`.${nombre} .toro-mc-esc`), eq, respaldo);
            $(`.${nombre} .toro-mc-cod`).textContent = eq.codigo;
            $(`.${nombre} .gol`).textContent = gol;
        };
        function pintarTanda(d, respaldos) {
            el.classList.toggle('en-tanda', !!d.tanda);
            if (!d.tanda) return;
            ['rojo', 'azul'].forEach((nombre, i) => {
                const fila = $(`.toro-mc-pfila[data-eq="${nombre}"]`), datos = d.tanda[i];
                pintarEscudo(fila.querySelector('.toro-mc-esc'), d[nombre], respaldos[i]);
                fila.querySelector('.toro-mc-cod').textContent = d[nombre].codigo;
                [...fila.querySelector('.toro-mc-puntos').children].forEach((p, j) => { p.className = datos.puntos[j]; });
                fila.querySelector('.toro-mc-pgol').textContent = `(${datos.goles})`;
                $(`.${nombre} .toro-mc-npen`).textContent = `(${datos.goles})`;
            });
        }
        let extraActual = null, conteo = null;
        // Al aparecer: la pestaña se ensancha, el valor entra con un pequeño rebote y la adición cuenta hasta su valor
        function pintarExtra(valor) {
            if (valor === extraActual) return;
            extraActual = valor;
            clearInterval(conteo);
            const antes = reloj.offsetWidth;
            reloj.classList.toggle('con-extra', valor !== null);
            if (valor === null) return;
            if (valor === 'inf') extra.innerHTML = INFINITO;
            else {
                extra.textContent = textoAdicion(0);
                const t0 = Date.now();
                conteo = setInterval(() => {
                    const k = Math.min(1, (Date.now() - t0) / 700);
                    extra.textContent = textoAdicion(Math.round(valor * (1 - (1 - k) * (1 - k))));
                    if (k === 1) clearInterval(conteo);
                }, 30);
            }
            reloj.animate([{ width: antes + 'px' }, { width: reloj.offsetWidth + 'px' }], { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
            extra.animate([{ opacity: 0, transform: 'translateY(8px) scale(0.7)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.3)' });
        }
        return {
            el,
            pintar(d) {
                el.classList.remove('larga', 'vertical');
                el.classList.add(d.variante);
                const respaldos = [{ sd: 0, colores: ['FF8725'] }, { sd: 0, colores: ['2380D6'] }];
                equipo('rojo', d.rojo, d.goles[0], respaldos[0]);
                equipo('azul', d.azul, d.goles[1], respaldos[1]);
                pintarTanda(d, respaldos);
                $('.mm').textContent = d.mm;
                $('.ss').textContent = ':' + d.ss;
                hora.classList.toggle('alerta', !!d.alerta);
                pintarExtra(d.extra === undefined ? null : d.extra);
            }
        };
    }

    // Lleva el elemento a { x, y } de 0 a 1 sin salirse de la pantalla, sea cual sea su tamaño
    function fijarPosicion(el, p) {
        const x = (p.x * 100).toFixed(2) + '%', y = (p.y * 100).toFixed(2) + '%';
        el.style.left = x;
        el.style.top = y;
        el.style.transform = `translate(-${x}, -${y})`;
    }

    // Tamaño y transparencia: zoom vuelve a maquetar en vez de escalar una imagen, así el texto sigue nítido
    function fijarApariencia(el, a) {
        el.style.zoom = String((a && a.escala) || 1);
        el.style.setProperty('--toro-op', String((a && a.opacidad) || 1));
    }

    // Grupos de equipos.js que tienen a los dos equipos del partido (la lista de la sala que los puso); sin ninguno, todos.
    // Así la abreviatura es la de esa sala: ToroMatch tiene las suyas (EQUIPOS_DATABASE de express_*.js).
    function gruposDelPartido(grupos, nombres) {
        const con = grupos.filter(g => nombres.every(n => !n || g.equipos.some(e => e.nombre === n)));
        return con.length ? con : grupos;
    }

    // Lado (0 rojo, 1 azul) del equipo de una línea de la tanda, comparando su etiqueta con la abreviatura y el nombre que
    // tenía el marcador antes de la tanda; -1 si no se sabe (no coincide o coincide con los dos)
    function ladoDe(etiqueta, ini) {
        const e = buscable(etiqueta), nombres = ini.nombres || [];
        const es = (eq, nombre) => !!e && (buscable(eq.codigo || '') === e || (!!nombre && buscable(nombre) === e));
        const r = es(ini.rojo, nombres[0]), a = es(ini.azul, nombres[1]);
        return r === a ? -1 : r ? 0 : 1;
    }

    // [fila rojo, fila azul] y los equipos del marcador durante la tanda. Pública: primero rojo. Express: primero local,
    // que después del 2T y del alargue juega de azul. Si la etiqueta de una línea dice de qué lado es, manda eso.
    function vistaTanda(tanda) {
        const ini = tanda.inicio, f = tanda.filas;
        let invertir = tanda.express;
        if (ini) {
            const l0 = ladoDe(f[0].etiqueta, ini), l1 = ladoDe(f[1].etiqueta, ini);
            if (l0 >= 0 && l0 !== l1) invertir = l0 === 1;
            else if (l1 >= 0 && l0 < 0) invertir = l1 === 0;
        }
        const filas = invertir ? [f[1], f[0]] : f;
        return {
            filas,
            rojo: ini ? ini.rojo : { codigo: codigoDe(filas[0].etiqueta) || 'RED', firma: null, escudo: null },
            azul: ini ? ini.azul : { codigo: codigoDe(filas[1].etiqueta) || 'BLU', firma: null, escudo: null },
            goles: ini ? ini.goles : ['-', '-']
        };
    }

    /* ---------- Adición: se lee del anuncio de la sala ---------- */
    // Real Futsal y express_RealFutsal.js (sin límite en HaxBall): "Se añaden 1 minuto y 30 segundos de adición". Vale
    // también otra forma de decirlo, por si otra sala lo anuncia distinto: se añade/agrega/suma, "de descuento", "tiempo
    // añadido/adicional/de reposición", "Descuento: 3'", "Adición: +2" (minutos), en palabras ("dos minutos", "un minuto
    // y medio", "medio minuto"), con decimales (1,5 minutos), en inglés ("added time", "stoppage time") o portugués
    // ("acréscimos"). Tiene que nombrar la adición y un tiempo: "30% de descuento", "silenciado 5 minutos", "Gol del
    // descuento al 8:30" o "Tiempo Extra" (el alargue) no lo son. Devuelve los segundos, o null.
    const RE_ADICION_DICE = /adici[oó]n|\bde descuento|\bdescuento\s*[:=]|tiempo (?:a[ñn]adido|agregado|adicional|de descuento|de reposici[oó]n)|minutos? adicionales|\bse (?:a[ñn]ade|agrega|suma|adiciona)n?\b|\b(?:added|stoppage|injury) time\b|acr[eé]scimos?/i;
    const PALABRA_NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
    // Un número en cifras (con decimales) o en palabras, que no sea la cola de otra palabra o número
    const NUM_ADICION = /(?<![\p{L}\d])(\d{1,3}(?:[.,]\d+)?|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|one|two|three|four|five|six|seven|eight|nine|ten)/.source;
    const RE_MIN_ADICION = new RegExp(NUM_ADICION + /\s*(?:minutos?|minutes?|mins?(?!\p{L})|['’′])(\s*y\s*medio)?/.source, 'iu');
    const RE_SEG_ADICION = new RegExp(NUM_ADICION + /\s*(?:segundos?|seconds?|segs?(?!\p{L})|secs?(?!\p{L})|s(?!\p{L})|["”″])/.source, 'iu');
    const RE_MIN_DESPUES = new RegExp(/minutos?(?: de (?:adici[oó]n|descuento|reposici[oó]n))?\s*[:=]\s*\+?/.source + NUM_ADICION, 'iu'); // "Minutos de descuento: 3"
    const numeroAdicion = x => (Object.hasOwn(PALABRA_NUM, x.toLowerCase()) ? PALABRA_NUM[x.toLowerCase()] : Number(x.replace(',', '.')));
    function leerAdicion(texto) {
        const t = String(texto);
        if (!RE_ADICION_DICE.test(t) || /%|ficha/i.test(t)) return null;
        const reloj = /(\d{1,2}):([0-5]\d)(?!\d)/.exec(t);
        if (reloj) return Number(reloj[1]) * 60 + Number(reloj[2]);
        const min = RE_MIN_ADICION.exec(t) || RE_MIN_DESPUES.exec(t), seg = RE_SEG_ADICION.exec(t);
        if (min || seg || /\bmedio minuto\b/i.test(t)) {
            const m = min ? numeroAdicion(min[1]) * 60 + (min[2] ? 30 : 0) : (/\bmedio minuto\b/i.test(t) ? 30 : 0);
            return Math.round(m + (seg ? numeroAdicion(seg[1]) : 0));
        }
        const solo = /\+\s*(\d{1,2})(?![\d:.,'’′"”″])/.exec(t); // "Adición: +2": sin unidad, minutos
        return solo && Number(solo[1]) <= 15 ? Number(solo[1]) * 60 : null;
    }

    /* ---------- Equipos del partido: se leen del anuncio de la sala ---------- */
    // Una sala que no es de ToroHax (o un equipo que no está en equipos.js, como los de la ToroCup) puede anunciar quién
    // juega: "🔴 Colo-Colo vs U. de Chile 🔵", "Colo-Colo 🆚 Universidad de Chile", "Local 2 - Visita contra …". Tiene que
    // ser toda la línea (sin nada más que adornos y el marcador). Primero va el rojo, salvo que 🔵 aparezca antes que 🔴.
    // Un nombre de equipos.js (sin importar mayúsculas, tildes ni letras decorativas) queda como está escrito ahí, para su
    // escudo y abreviatura; otro queda tal cual. Devuelve [rojo, azul] o null.
    const RE_ROJO = /🔴|🟥|❤️/u, RE_AZUL = /🔵|🟦|💙/u;
    function leerEquiposAnuncio(texto, grupos) {
        const t = String(texto).replace(/🆚/gu, ' vs ');
        const limpio = t.replace(/[^\p{L}\p{N}\s.'’&()\-]/gu, ' ').replace(/\s+/g, ' ').trim();
        const m = /^(.+?) (?:vs\.?|contra) (.+)$/i.exec(limpio);
        if (!m) return null;
        const lado = x => x.replace(/^[\s\d.\-]+|[\s\d.\-]+$/g, '').trim(); // sin el marcador ("Colo-Colo 2")
        const nombres = [lado(m[1]), lado(m[2])];
        if (!nombres.every(n => n.length >= 2 && n.length <= 30 && /\p{L}/u.test(n) && n.split(' ').length <= 4)) return null;
        const conocidos = new Map();
        for (const g of grupos || raiz.TORO_EQUIPOS || []) for (const e of g.equipos || []) conocidos.set(buscable(e.nombre), e.nombre);
        const r = nombres.map(n => conocidos.get(buscable(n)) || n);
        const iR = t.search(RE_ROJO), iA = t.search(RE_AZUL);
        return iR >= 0 && iA >= 0 && iA < iR ? [r[1], r[0]] : r;
    }

    /* ---------- Tanda de penales: se lee de los anuncios de las salas ---------- */
    // Pública (ToroRealFutsal2026.js): "Equipo | 🟢🔴⚪⚪⚪ | [1]", ya con la ventana de los últimos 5.
    // Express (express_*.js): "🐂 ABR: 1 | 🟢🔴⚪⚪⚪ | (🟢)": siempre los 5 primeros más el penal de la ronda actual,
    // así que el historial desde el sexto se arma aquí. El logo es opcional y la abreviatura puede traer espacios ("UC ").
    // Se toleran espacios de más o de menos y ✅ ❌ ⬜ en vez de 🟢 🔴 ⚪, por si otra sala lo escribe distinto.
    // Si cambias esos textos, actualiza estas expresiones.
    const PUNTO = { '🟢': 'v', '✅': 'v', '🔴': 'r', '❌': 'r', '⚪': 'b', '⬜': 'b' };
    const UN_PUNTO = '(?:🟢|✅|🔴|❌|⚪|⬜)\\uFE0F?';
    const CINCO = `(?:${UN_PUNTO}\\s*){5}`;
    const RE_PENAL_PUBLICA = new RegExp(`^(.+?)\\s*\\|\\s*(${CINCO})\\|\\s*\\[\\s*(\\d+)\\s*\\]$`, 'u');
    const RE_PENAL_EXPRESS = new RegExp(`^(?:[^\\s\\p{L}]+\\s+)?(.+?)\\s*:\\s*(\\d+)\\s*\\|\\s*(${CINCO})\\|(?:\\s*\\(\\s*(${UN_PUNTO})\\s*\\))?$`, 'u');
    const aPuntos = t => [...t.matchAll(/🟢|✅|🔴|❌|⚪|⬜/gu)].map(m => PUNTO[m[0]]);
    const filaVacia = () => ({ etiqueta: '', goles: 0, puntos: ['b', 'b', 'b', 'b', 'b'] });

    const nuevaTanda = () => ({ express: false, pendiente: null, hist: [[], []], previo: ['', ''], ultima: -1, filas: [filaVacia(), filaVacia()] });

    function filasDeHistorial(t) {
        const inicio = Math.max(t.hist[0].length, t.hist[1].length, 5) - 5;
        t.filas = t.hist.map((h, k) => ({
            etiqueta: t.filas[k].etiqueta,
            goles: h.filter(p => p === 'v').length,
            puntos: [0, 1, 2, 3, 4].map(i => h[inicio + i] || 'b')
        }));
    }

    // Devuelve true si el texto era parte de la tanda. Cada anuncio trae dos líneas seguidas, una por equipo.
    // Una tanda puede acabar sin su anuncio (la sala se reinicia, el partido se suspende) o seguir de inmediato otro partido.
    // retrocedio: el reloj del juego volvió atrás. En la pública la tanda corre en un solo juego; en express cada penal es
    // un juego nuevo, que nunca llega a TANDA_RELOJ_MAX segundos: si llega, ya es otro partido.
    const TANDA_RELOJ_MAX = 120;
    // Empieza y termina (el programa y el visor). RF: "¡HAY EMPATE Y NOS VAMOS A LOS PENALES!", "¡FIN DE LA TANDA! ¡EL
    // GANADOR ES …!"; express: "⚖️ ¡NOS VAMOS A LOS PENALES!", "🏆 ¡… SE LLEVA LA VICTORIA EN PENALES!"
    const RE_INICIO_TANDA = /NOS VAMOS A (?:LOS )?PENALES/i;
    const RE_FIN_TANDA = /FIN DE LA TANDA|VICTORIA EN (?:LOS )?PENALES/i;
    function tandaSigue(t, retrocedio, segundos) {
        if (retrocedio) {
            t.reinicio = true;
            if (t.fin || (t.vistos && !t.express)) return false;
        }
        return !(t.reinicio && segundos > TANDA_RELOJ_MAX);
    }

    function anotarPenal(t, texto) {
        const tx = String(texto).trim();
        if (/^📊 Tanda actual:/u.test(tx)) { // !anular de la sala: se borra el último penal
            if (t.ultima >= 0) {
                t.hist[t.ultima].pop();
                t.previo[t.ultima] = 'b';
                t.ultima = -1;
                filasDeHistorial(t);
            }
            return true;
        }
        let linea = null, m = RE_PENAL_PUBLICA.exec(tx);
        if (m) linea = { etiqueta: m[1].trim(), goles: Number(m[3]), puntos: aPuntos(m[2]) };
        else if ((m = RE_PENAL_EXPRESS.exec(tx))) linea = { etiqueta: m[1].trim(), base: aPuntos(m[3]), extra: m[4] ? aPuntos(m[4])[0] : '' };
        if (!linea) { t.pendiente = null; return false; }
        t.vistos = true;
        if (!t.pendiente) { t.pendiente = linea; return true; }
        const par = [t.pendiente, linea];
        t.pendiente = null;
        if (!linea.base) { t.filas = par; return true; }
        t.express = true;
        par.forEach((l, k) => {
            t.filas[k].etiqueta = l.etiqueta;
            const antes = t.hist[k].length;
            t.hist[k] = l.base.filter(p => p !== 'b').concat(t.hist[k].slice(5));
            // Ronda 6 en adelante: nuevo si el rival aún no patea esa ronda, o si en el anuncio anterior este equipo faltaba
            if (l.extra && l.extra !== 'b' && (par[1 - k].extra === 'b' || t.previo[k] === 'b')) t.hist[k].push(l.extra);
            t.previo[k] = l.extra;
            if (t.hist[k].length > antes) t.ultima = k;
        });
        filasDeHistorial(t);
        return true;
    }

    // Listas desplegables con el diseño de la web (pagina/styles.css, "Menú desplegable personalizado"): cualquier <select>
    // del documento abre esta lista en vez de la del sistema. El <select> sigue siendo el dueño del valor y de cómo se ve
    // cerrado; la lista se arma al abrir, así que nunca queda desfasada. La usan la carcasa (Ajustes, Taller) y HaxBall.
    const DESPLEGABLE_CSS = `
select.toro-abierto { border-color: #42D3C4 !important; box-shadow: 0 0 10px rgba(66, 211, 196, 0.2) !important; }
select.toro-abierto:not(.toro-arriba) { border-bottom-left-radius: 0 !important; border-bottom-right-radius: 0 !important; }
select.toro-abierto.toro-arriba { border-top-left-radius: 0 !important; border-top-right-radius: 0 !important; }
.toro-desplegable { position: fixed; z-index: 2147483000; box-sizing: border-box; max-width: min(460px, 92vw); overflow: hidden auto; padding: 4px 0;
    background: #011412; border: 1px solid #FFD342; border-top: none; border-radius: 0 0 8px 8px; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.8);
    color: #ddd; text-align: left; user-select: none; animation: toro-desplegar 0.2s ease; }
.toro-desplegable.arriba { border-top: 1px solid #FFD342; border-bottom: none; border-radius: 8px 8px 0 0; animation-name: toro-desplegar-arriba; }
@keyframes toro-desplegar { from { opacity: 0; transform: translateY(-8px); } }
@keyframes toro-desplegar-arriba { from { opacity: 0; transform: translateY(10px); } }
.toro-desplegable .opcion { padding: 0.7em 1em; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; transition: background-color 0.15s ease, color 0.15s ease; }
.toro-desplegable .opcion.marcada { background-color: rgba(255, 211, 66, 0.1); color: #fff; }
.toro-desplegable .opcion.elegida { background: #12b99d; color: #fff; font-weight: 700; }
.toro-desplegable .opcion.elegida.marcada { background: #16c9aa; }
.toro-desplegable .opcion.apagada { color: #666; cursor: default; }
.toro-desplegable .grupo { padding: 0.6em 1em 0.3em; color: #FFD342; font-size: 0.8em; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }`;
    const conDesplegables = new WeakSet();
    function desplegables(doc) {
        const win = doc.defaultView;
        if (!win || conDesplegables.has(doc)) return;
        conDesplegables.add(doc);
        let sel = null, lista = null, marca = -1, buscar = '', tBuscar = 0;
        const sirve = s => s && s.tagName === 'SELECT' && !s.multiple && !(s.size > 1) && !s.disabled;
        const cerrar = () => {
            if (!sel) return;
            sel.classList.remove('toro-abierto', 'toro-arriba');
            lista.remove();
            sel = lista = null;
            buscar = '';
        };
        const marcar = (i, mostrar) => {
            marca = i;
            lista.querySelectorAll('.opcion').forEach(o => {
                const esta = +o.dataset.i === i;
                o.classList.toggle('marcada', esta);
                if (esta && mostrar) o.scrollIntoView({ block: 'nearest' });
            });
        };
        const elegir = i => {
            const s = sel, o = s.options[i];
            cerrar();
            if (!s.isConnected) return;
            s.focus();
            if (!o || o.disabled || i === s.selectedIndex) return;
            s.selectedIndex = i;
            s.dispatchEvent(new win.Event('input', { bubbles: true }));
            s.dispatchEvent(new win.Event('change', { bubbles: true }));
        };
        const abrir = s => {
            if (!doc.getElementById('toro-desplegables')) {
                const estilo = doc.createElement('style');
                estilo.id = 'toro-desplegables';
                estilo.textContent = DESPLEGABLE_CSS;
                (doc.head || doc.documentElement).appendChild(estilo);
            }
            sel = s;
            lista = doc.createElement('div');
            lista.className = 'toro-desplegable';
            lista.setAttribute('role', 'listbox');
            const agregar = o => {
                if (o.tagName !== 'OPTION' || o.hidden) return;
                const d = doc.createElement('div');
                d.className = 'opcion' + (o.index === s.selectedIndex ? ' elegida' : '') + (o.disabled ? ' apagada' : '');
                d.setAttribute('role', 'option');
                d.dataset.i = o.index;
                d.textContent = o.text;
                lista.appendChild(d);
            };
            for (const h of s.children) {
                if (h.tagName !== 'OPTGROUP') { agregar(h); continue; }
                if (h.hidden) continue;
                const g = doc.createElement('div');
                g.className = 'grupo';
                g.textContent = h.label;
                lista.appendChild(g);
                for (const o of h.children) agregar(o);
            }
            const r = s.getBoundingClientRect(), cs = win.getComputedStyle(s);
            lista.style.fontFamily = cs.fontFamily;
            lista.style.fontSize = cs.fontSize;
            lista.style.minWidth = r.width + 'px';
            doc.body.appendChild(lista);
            const abajo = win.innerHeight - r.bottom, arriba = abajo < Math.min(lista.scrollHeight, 250) && r.top > abajo;
            lista.style.maxHeight = Math.max(90, Math.min(250, (arriba ? r.top : abajo) - 8)) + 'px';
            lista.style.left = Math.max(4, Math.min(r.left, win.innerWidth - lista.offsetWidth - 4)) + 'px';
            if (arriba) lista.style.bottom = (win.innerHeight - r.top) + 'px';
            else lista.style.top = r.bottom + 'px';
            lista.classList.toggle('arriba', arriba);
            s.classList.add('toro-abierto');
            s.classList.toggle('toro-arriba', arriba);
            lista.addEventListener('mousedown', e => e.preventDefault()); // el foco se queda en el <select>
            lista.addEventListener('mousemove', e => { const o = e.target.closest('.opcion'); if (o && +o.dataset.i !== marca) marcar(+o.dataset.i, false); });
            lista.addEventListener('click', e => { const o = e.target.closest('.opcion'); if (o && !o.classList.contains('apagada')) elegir(+o.dataset.i); });
            marcar(s.selectedIndex, true);
        };
        win.addEventListener('mousedown', e => {
            if (lista && lista.contains(e.target)) return;
            const s = e.target.closest ? e.target.closest('select') : null, era = sel;
            cerrar();
            if (e.button !== 0 || !sirve(s)) return;
            e.preventDefault(); // sin la lista del sistema
            s.focus();
            if (s !== era) abrir(s);
        }, true);
        win.addEventListener('keydown', e => {
            if (!sel) {
                if (sirve(e.target) && (e.key === ' ' || e.key === 'Enter' || e.key === 'F4' || (e.altKey && /^Arrow(Down|Up)$/.test(e.key)))) {
                    e.preventDefault();
                    e.stopPropagation();
                    abrir(e.target);
                }
                return;
            }
            const ops = sel.options, paso = (desde, d) => {
                let i = desde + d;
                while (i >= 0 && i < ops.length && (ops[i].disabled || ops[i].hidden)) i += d;
                if (i >= 0 && i < ops.length) marcar(i, true);
            };
            if (e.key === 'ArrowDown') paso(marca, 1);
            else if (e.key === 'ArrowUp') paso(marca, -1);
            else if (e.key === 'Home') paso(-1, 1);
            else if (e.key === 'End') paso(ops.length, -1);
            else if (e.key === 'Enter' || (e.key === ' ' && !buscar)) elegir(marca);
            else if (e.key === 'Escape') { const s = sel; cerrar(); s.focus(); }
            else if (e.key === 'Tab') { cerrar(); return; }
            else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { // escribir busca, como en la lista del sistema
                clearTimeout(tBuscar);
                tBuscar = setTimeout(() => { buscar = ''; }, 700);
                buscar += e.key.toLowerCase();
                const i = Array.prototype.findIndex.call(ops, o => !o.disabled && !o.hidden && o.text.trim().toLowerCase().startsWith(buscar));
                if (i >= 0) marcar(i, true);
            } else return;
            e.preventDefault();
            e.stopPropagation();
        }, true);
        win.addEventListener('scroll', e => { if (lista && !lista.contains(e.target)) cerrar(); }, true);
        win.addEventListener('resize', cerrar);
        win.addEventListener('blur', cerrar);
    }

    raiz.ToroKitRender = {
        claveEscudo, SILUETA_ESCUDO, codigoDe, equiposDeFirmas, gruposDelPartido, leerAdicion, leerEquiposAnuncio, ordenRanking, sortearClima, sonidoClima, impactoGol, pasoFpsAuto, textoToroMatch, pintarEscudo, MARCADOR_CSS, crearMarcador, dibujarMarcadorLienzo, fijarPosicion, fijarApariencia, nuevaTanda, anotarPenal, vistaTanda, tandaSigue, TANDA_RELOJ_MAX, RE_INICIO_TANDA, RE_FIN_TANDA,
        FUENTES, URL_FUENTES, FUENTE_GOOGLE, CLAVE_FUENTE, FORMAS, CON_GROSOR, PATRONES, CON_SEMILLA, CON_DENSIDAD, MAX_CONTENIDO, ESTILOS_DEGRADADO, MAX_PUNTOS, MAX_COLORES_DEGRADADO, SALAS,
        hex, anguloInterno, gradosDeInterno, coincideFirma, firmasDeEquipo, coincideKit, aVector, sanear, MAX_KITS,
        base, capas, buscable, codigoDeEnlace, esEmoji, letrasDe, texto, textoHaxball, renderizar, lienzo, lienzoCapas, cargarImagenes, cargarFuenteGoogle, cargarFuenteArchivo, desplegables
    };
})(typeof window !== 'undefined' ? window : globalThis);

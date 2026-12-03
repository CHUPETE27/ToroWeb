/**
 * @param {string} elementId
 * @param {Array<string>} colorsArr
 * @param {number|string} angleHax
 * @param {string} textCol
 */
function dibujarAvatarHaxball(elementId, colorsArr, angleHax, textCol) {
    const avatar = document.getElementById(elementId);
    if (!avatar) return;

    const cssAngle = (parseInt(angleHax) || 0) + 90;

    if (colorsArr.length === 1) {
        avatar.style.background = colorsArr[0];
    } else if (colorsArr.length === 2) {
        avatar.style.background = `linear-gradient(${cssAngle}deg, ${colorsArr[0]} 50%, ${colorsArr[1]} 50%)`;
    } else {
        avatar.style.background = `linear-gradient(${cssAngle}deg, ${colorsArr[0]} 33.33%, ${colorsArr[1]} 33.33% 66.66%, ${colorsArr[2]} 66.66%)`;
    }

    avatar.style.color = textCol;
}

// El mismo disco en SVG (cartas del álbum, album.js): mismas franjas, ángulo y proporciones que .hax-avatar-preview.
// Si cambias cómo se reparten las franjas arriba, cámbialo también aquí.
function svgAvatarHaxball(colorsArr, angleHax, textCol, cx, cy, r, texto = 'TH') {
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const colores = colorsArr.slice(0, 3);
    const g = el('g', {});
    const defs = el('defs', {});
    let relleno = colores[0];
    if (colores.length > 1) {
        // linear-gradient(<ángulo CSS>) sobre el cuadrado del disco: la línea del degradado cruza de esquina a esquina
        const a = ((parseInt(angleHax) || 0) + 90) * Math.PI / 180;
        const h = (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a))) / 2;
        const id = `hax-g-${(parseInt(angleHax) || 0)}-${colores.join('-').replace(/[^0-9a-z-]/gi, '')}`;
        const grad = el('linearGradient', { id, x1: 0.5 - Math.sin(a) * h, y1: 0.5 + Math.cos(a) * h, x2: 0.5 + Math.sin(a) * h, y2: 0.5 - Math.cos(a) * h });
        colores.forEach((c, i) => {
            grad.appendChild(el('stop', { offset: i / colores.length, 'stop-color': c }));
            grad.appendChild(el('stop', { offset: (i + 1) / colores.length, 'stop-color': c }));
        });
        defs.appendChild(grad);
        relleno = `url(#${id})`;
    }
    const sombra = el('filter', { id: 'hax-sombra-texto', x: '-50%', y: '-50%', width: '200%', height: '200%' });
    sombra.appendChild(el('feDropShadow', { dx: r * 0.036, dy: r * 0.036, stdDeviation: r * 0.045, 'flood-color': '#000', 'flood-opacity': 0.8 }));
    defs.appendChild(sombra);
    // La sombra interior de .hax-avatar-preview (inset 0 -10px 20px): oscurece el borde, más abajo que arriba
    const volumen = el('radialGradient', { id: 'hax-volumen', cx: 0.5, cy: 0.38, r: 0.68 });
    volumen.appendChild(el('stop', { offset: 0.62, 'stop-color': '#000', 'stop-opacity': 0 }));
    volumen.appendChild(el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0.5 }));
    defs.appendChild(volumen);
    const borde = r * 0.073;
    const t = el('text',{ x: cx, y: cy, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: textCol, filter: 'url(#hax-sombra-texto)',
        'font-family': 'Arial, sans-serif', 'font-weight': 900, 'font-size': r * 0.87 });
    t.textContent = texto;
    g.append(defs, el('circle', { cx, cy, r: r - borde / 2, fill: relleno, stroke: '#111', 'stroke-width': borde }),
        el('circle', { cx, cy, r: r - borde, fill: 'url(#hax-volumen)' }), t);
    return g;
}
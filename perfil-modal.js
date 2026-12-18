// Ficha de un jugador en una ventana (la de rankings.html), compartida: rankings.html e impostor.html.
// ToroPerfil.abrir(numericId, { temporada, soloGraficos }) la abre con los datos de /get-player/:id. Estilos: styles.css, sección 9 (.perfil-modal).
// Los gráficos (quickchart) son copia de los de perfil.html: cámbialos juntos.
(function () {
    const API = 'https://torobot-izu5.onrender.com';
    let capa = null;
    const $ = id => document.getElementById(id);

    function nivel(elo, min, max) {
        const tercio = (max - min) / 3;
        return elo < min + tercio ? '1️⃣' : elo < min + tercio * 2 ? '2️⃣' : '3️⃣';
    }
    // Copia de getPlayerRankString de las salas: cámbialas juntas.
    function rango(elo) {
        const e = elo !== undefined ? elo : 200;
        const tramos = [[360, '🐓', 0], [810, '🦙', 360], [1400, '🐑', 810], [2150, '🐖', 1400], [3050, '🐄', 2150], [3950, '🐎', 3050], [5000, '🐃', 3950]];
        for (const [max, animal, min] of tramos) if (e < max) return `${animal} ${nivel(e, min, max)}`;
        return '🐂';
    }

    // Solo HTML fijo: los datos del jugador entran después con textContent.
    function armar() {
        capa = document.createElement('div');
        capa.className = 'modal-overlay perfil-modal';
        capa.id = 'playerModal';
        capa.innerHTML = `
        <div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="m_name">
            <i class="fa-solid fa-xmark close-modal" data-cerrar role="button" tabindex="0" aria-label="Cerrar"></i>
            <div class="modal-header">
                <img id="m_avatar" class="modal-avatar" src="" alt="Avatar">
                <h2 id="m_name" class="modal-name">Cargando...</h2>
                <span id="m_discord" class="modal-discord"></span>
                <p class="modal-id-rank">ID: <strong id="m_id">#0</strong> | <span id="m_rankLabel">Rango</span>: <strong id="m_rank">...</strong></p>
            </div>
            <div class="totales-bar" id="m_barTotales"></div>
            <div class="modal-stats-grid">
                <div class="box list-box"><h3><i class="fa-solid fa-chart-line"></i> Estadísticas</h3><ul id="m_listEstadisticas"></ul></div>
                <div class="box list-box"><h3><i class="fa-solid fa-hands-bound"></i> Arquero</h3><ul id="m_listArquero"></ul></div>
                <div class="box list-box"><h3><i class="fa-solid fa-percent"></i> Promedios</h3><ul id="m_listPromedios"></ul></div>
            </div>
            <div id="m_charts" style="display: none;">
                <div class="modal-charts-grid three-cols">
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-shoe-prints"></i> Pases</h4><p class="chart-num-sub">Precisión: <strong id="m_passPct" style="color: #2df2c1;">0%</strong></p><img id="m_chartPases" src="" alt="Gráfico de pases"></div>
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-balance-scale"></i> Estilo: <span id="m_position" style="color:white;">...</span></h4><p class="chart-num-sub">⚔️ Atq: <span id="m_atkPct">0</span>% | 🛡️ Def: <span id="m_defPct">0</span>%</p><img id="m_chartPie" src="" alt="Gráfico de estilo"></div>
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-clock-rotate-left"></i> Historial</h4><p>Distribución de resultados.</p><img id="m_chartDoughnut" src="" alt="Gráfico de resultados"></div>
                </div>
                <div class="modal-charts-grid three-cols">
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-crosshairs"></i> Tiros</h4><p class="chart-num-sub">Efectividad: <strong id="m_golesTirosPct" style="color: #2df2c1;">0%</strong> | Al arco: <strong id="m_golesArcoPct" style="color: #2df2c1;">0%</strong></p><img id="m_chartTiros" src="" alt="Gráfico de Tiros"></div>
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-bullseye"></i> Penales Lanzados</h4><p>Efectividad Pateando</p><img id="m_chartPenalesLanzados" src="" alt="Gráfico Penales Lanzados"></div>
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-hands"></i> Penales Recibidos</h4><p>Efectividad Atajando</p><img id="m_chartPenalesAtajados" src="" alt="Gráfico Penales Atajados"></div>
                </div>
            </div>
            <div id="m_noChartsMsg" style="text-align: center; color: #ccc; margin-bottom: 20px;"></div>
        </div>`;
        document.body.appendChild(capa);
        capa.addEventListener('click', e => { if (e.target === capa || e.target.closest('[data-cerrar]')) cerrar(); });
        document.addEventListener('keydown', e => {
            if (capa.style.display !== 'flex') return;
            if (e.key === 'Escape' || ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-cerrar]'))) { e.preventDefault(); cerrar(); }
        });
    }
    function cerrar() { if (capa) capa.style.display = 'none'; }

    function filas(ul, items) {
        $(ul).replaceChildren(...items.map(([icono, etiqueta, valor]) => {
            const li = document.createElement('li'), span = document.createElement('span'), i = document.createElement('i'), b = document.createElement('strong');
            i.className = `fa-solid ${icono}`;
            span.append(i, ` ${etiqueta}:`);
            b.textContent = valor;
            li.append(span, ' ', b);
            return li;
        }));
    }
    function totales(items) {
        $('m_barTotales').replaceChildren(...items.map(([icono, etiqueta, valor]) => {
            const div = document.createElement('div'), span = document.createElement('span'), i = document.createElement('i'), b = document.createElement('strong');
            div.className = 'totales-item';
            i.className = `fa-solid ${icono}`;
            span.append(i, ` ${etiqueta}`);
            b.textContent = valor;
            div.append(span, b);
            return div;
        }));
    }
    function alerta(titulo, msg) { if (window.ThUI) ThUI.alert(msg, { title: titulo, tone: 'error' }); }

    async function abrir(id, opciones) {
        const temporada = !!(opciones && opciones.temporada);
        const soloGraficos = !!(opciones && opciones.soloGraficos);
        if (!capa) armar();
        capa.classList.toggle('solo-graficos', soloGraficos);
        capa.style.display = 'flex';
        $('m_name').textContent = 'Cargando...';
        $('m_charts').style.display = 'none';
        $('m_noChartsMsg').style.display = 'none';
        $('m_barTotales').replaceChildren();
        ['m_listEstadisticas', 'm_listArquero', 'm_listPromedios'].forEach(u => $(u).replaceChildren());
        ['m_chartPases', 'm_chartPie', 'm_chartDoughnut', 'm_chartTiros', 'm_chartPenalesLanzados', 'm_chartPenalesAtajados'].forEach(c => $(c).removeAttribute('src'));
        try {
            const p = await fetch(`${API}/get-player/${encodeURIComponent(id)}`).then(r => r.json());
            if (p.error || p.message === 'Nuevo') {
                cerrar();
                return alerta('Jugador Inexistente', `No encontramos a ningún jugador con la ID #${id}.`);
            }
            const avatar = /^https:\/\//.test(p.discordAvatarUrl || '') ? p.discordAvatarUrl
                : `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=111&color=FFD342&rounded=true&bold=true&size=100`;
            $('m_avatar').src = avatar;
            const dLabel = $('m_discord');
            const discord = p.discordName || (!soloGraficos && p.discordId ? `ID: ${p.discordId}` : '');
            if (discord) {
                const i = document.createElement('i');
                i.className = 'fa-brands fa-discord';
                dLabel.replaceChildren(i, ` ${discord}`);
                dLabel.style.display = 'inline-block';
            } else dLabel.style.display = 'none';
            $('m_name').textContent = p.name;

            const v = campo => (temporada ? p[`temp_${campo}`] : p[campo]) || 0;
            const part = v('partidos'), ganados = v('ganados'), perdidos = v('perdidos'), mvps = v('mvps'), puntaje = v('puntajeTotal');
            const goles = v('golesAnotados'), asist = v('asistencias'), recup = v('intercepciones'), despejes = v('despejes'), pasesC = v('pasesCompletados'), pasesP = v('pasesPerdidos');
            const golesTiroLibre = v('golesTiroLibre'), golesPenal = v('golesPenal'), penalesLanzados = v('penalesLanzados');
            const atajadas = v('atajadas'), partidos_gk = v('partidos_gk'), penalesAtajados = v('penalesAtajados'), penalesRecibidos = v('penalesRecibidos');
            const port0 = v('porteria_0'), golesRec = v('golesRecibidos'), tirosArco = v('tiros_arco'), tirosErrados = v('tiros_errados');
            const tirosTotales = tirosArco + tirosErrados;

            const winRate = part > 0 ? ((ganados / part) * 100).toFixed(2) : 0;
            const promPuntos = part > 0 ? (puntaje / part).toFixed(1) : 0;
            const promGoles = part > 0 ? (goles / part).toFixed(2) : 0;
            const promAsist = part > 0 ? (asist / part).toFixed(2) : 0;
            const promAtajadas = partidos_gk > 0 ? (atajadas / partidos_gk).toFixed(2) : 0;
            const promDefensas = part > 0 ? (recup / part).toFixed(2) : 0;
            const promDespejes = part > 0 ? (despejes / part).toFixed(2) : 0;
            const promGolesRec = partidos_gk > 0 ? (golesRec / partidos_gk).toFixed(2) : 0;
            const pasesTotales = pasesC + pasesP;
            const precisionPases = pasesTotales > 0 ? ((pasesC / pasesTotales) * 100).toFixed(1) : 0;

            if (!soloGraficos) {
                $('m_id').textContent = p.numericId;
                $('m_rankLabel').textContent = temporada ? 'Rango' : 'Puntos';
                $('m_rank').textContent = temporada ? rango(p.elo) : puntaje;
                totales([['fa-calendar-check', 'Partidos', part], ['fa-check-circle', 'Victorias', ganados], ['fa-times-circle', 'Derrotas', perdidos],
                    ['fa-medal', 'MVPs', mvps], ['fa-percent', 'WinRate', `${winRate}%`]]);
                filas('m_listEstadisticas', [['fa-star', 'Puntos', puntaje], ['fa-futbol', 'Goles Totales', goles], ['fa-crosshairs', 'Tiros Totales', tirosTotales],
                    ['fa-handshake', 'Asistencias', asist], ['fa-right-left', 'Pases Completos', pasesC], ['fa-shield-halved', 'Recuperaciones', recup], ['fa-broom', 'Despejes', despejes],
                    ['fa-shoe-prints', 'Goles (Tiro Libre)', golesTiroLibre], ['fa-bullseye', 'Goles (Penal)', golesPenal], ['fa-person-running', 'Penales Lanzados', penalesLanzados]]);
                filas('m_listArquero', [['fa-calendar-check', 'Partidos (GK)', partidos_gk], ['fa-lock', 'Porterías en 0', port0], ['fa-hands', 'Atajadas', atajadas],
                    ['fa-hand-sparkles', 'Atajadas p/p', promAtajadas], ['fa-times-circle', 'Goles Recibidos', golesRec], ['fa-chart-line', 'Goles Recib. p/p', promGolesRec],
                    ['fa-hands-bound', 'Penales Atajados', penalesAtajados], ['fa-bullseye', 'Penales Recibidos', penalesRecibidos]]);
                filas('m_listPromedios', [['fa-star', 'Puntos', `${promPuntos} p/p`], ['fa-futbol', 'Goles', `${promGoles} g/p`], ['fa-handshake', 'Asistencias', `${promAsist} a/p`],
                    ['fa-right-left', 'Pases', `${pasesC} ✅ / ${pasesP} ❌`], ['fa-crosshairs', 'Tiros', `${tirosArco} ✅ / ${tirosErrados} ❌`], ['fa-shield-halved', 'Recuperaciones', `${promDefensas} r/p`],
                    ['fa-broom', 'Despejes', `${promDespejes} d/p`]]);
            }

            if (part > 0) {
                graficos({ promGoles, promAsist, promAtajadas, promDefensas, promDespejes, ganados, perdidos, mvps, pasesC, pasesP, pasesTotales, precisionPases, golesPenal, penalesLanzados, penalesAtajados, penalesRecibidos, goles, tirosArco, tirosTotales }, soloGraficos);
            } else {
                $('m_noChartsMsg').style.display = 'block';
                $('m_noChartsMsg').textContent = `⚠️ El jugador debe jugar al menos un partido en ${temporada ? 'esta temporada' : 'histórico'} para desbloquear los gráficos.`;
            }
        } catch (e) {
            cerrar();
            alerta('Error de Conexión', 'No pudimos conectar con el servidor para cargar este perfil.');
        }
    }

    function grafico(id, datos) {
        $(id).src = `https://quickchart.io/chart?w=300&h=250&c=${encodeURIComponent(JSON.stringify(datos))}&bkg=transparent`;
    }
    function proporciones(vals) {
        const suma = vals.reduce((a, b) => a + (b > 0 ? b : 0), 0);
        if (suma <= 0) return vals.map(() => 0);
        return vals.map(v => v > 0 ? +(v / suma).toFixed(4) : 0);
    }
    function graficos(s, soloGraficos) {
        $('m_charts').style.display = 'block';
        $('m_noChartsMsg').style.display = 'none';
        if (!soloGraficos) $('m_passPct').textContent = s.precisionPases + '%';
        const datosPases = soloGraficos ? (s.pasesTotales > 0 ? [+(s.pasesC / s.pasesTotales).toFixed(4), +(s.pasesP / s.pasesTotales).toFixed(4)] : [0, 0]) : [s.pasesC, s.pasesP];
        grafico('m_chartPases', { type: 'horizontalBar', data: { labels: ['Completados', 'Perdidos'], datasets: [{ data: datosPases, backgroundColor: ['#2df2c1', '#cc2a2a'], borderColor: '#111', borderWidth: 2 }] }, options: { legend: { display: false }, scales: { xAxes: [{ ticks: { min: 0, max: soloGraficos ? 1 : (s.pasesTotales > 0 ? s.pasesTotales : 1), display: !soloGraficos, fontColor: '#fff' }, gridLines: { color: 'rgba(255, 255, 255, 0.1)' } }], yAxes: [{ ticks: { fontColor: '#fff', fontSize: 13, fontStyle: 'bold' }, gridLines: { display: false } }] }, plugins: { datalabels: soloGraficos ? { display: false } : { color: '#111', font: { weight: 'bold', size: 14 }, align: 'center', formatter: 'function(value) { return value; }' } } } });

        // Misma copia en perfil.html: cámbialas juntas
        if (!soloGraficos) {
            $('m_golesTirosPct').textContent = (s.tirosTotales > 0 ? ((s.goles / s.tirosTotales) * 100).toFixed(1) : 0) + '%';
            $('m_golesArcoPct').textContent = (s.tirosArco > 0 ? ((s.goles / s.tirosArco) * 100).toFixed(1) : 0) + '%';
        }
        // yAxes stacked sin xAxes stacked: las barras de un mismo renglón se superponen en lugar de sumarse
        const golesNorm = s.tirosTotales > 0 ? +(s.goles / s.tirosTotales).toFixed(4) : 0;
        const arcoNorm = s.tirosTotales > 0 ? +(s.tirosArco / s.tirosTotales).toFixed(4) : 0;
        const dsTiros = { label: 'Tiros', data: soloGraficos ? [s.tirosTotales > 0 ? 1 : 0, arcoNorm] : [s.tirosTotales, s.tirosArco], backgroundColor: '#cc2a2a', borderColor: '#111', borderWidth: 2 };
        if (!soloGraficos) dsTiros.datalabels = { anchor: 'end', align: 'start' };
        grafico('m_chartTiros', { type: 'horizontalBar', data: { labels: ['Totales', 'Al arco'], datasets: [{ label: 'Goles', data: soloGraficos ? [golesNorm, golesNorm] : [s.goles, s.goles], backgroundColor: '#2df2c1', borderColor: '#111', borderWidth: 2 }, dsTiros] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, scales: { xAxes: [{ ticks: { min: 0, max: soloGraficos ? 1 : (s.tirosTotales > 0 ? s.tirosTotales : 1), display: !soloGraficos, fontColor: '#fff' }, gridLines: { color: 'rgba(255, 255, 255, 0.1)' } }], yAxes: [{ stacked: true, ticks: { fontColor: '#fff', fontSize: 13, fontStyle: 'bold' }, gridLines: { display: false } }] }, plugins: { datalabels: soloGraficos ? { display: false } : { color: '#111', font: { weight: 'bold', size: 14 }, align: 'center', formatter: 'function(value) { return value; }' } } } });

        const datosHistorial = soloGraficos ? proporciones([s.ganados, s.perdidos, s.mvps]) : [s.ganados, s.perdidos, s.mvps];
        grafico('m_chartDoughnut', { type: 'doughnut', data: { labels: ['Victorias', 'Derrotas', 'MVPs'], datasets: [{ data: datosHistorial, backgroundColor: ['#10af10', '#8b1515', '#D3A778'], borderColor: '#111', borderWidth: 3 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: soloGraficos ? { display: false } : { color: '#fff', font: { weight: 'bold' } } } } });

        const penalesFallados = s.penalesLanzados - s.golesPenal;
        const datosPenLanz = soloGraficos ? proporciones([s.golesPenal, penalesFallados > 0 ? penalesFallados : 0]) : [s.golesPenal, penalesFallados > 0 ? penalesFallados : 0];
        grafico('m_chartPenalesLanzados', { type: 'doughnut', data: { labels: ['Convertidos', 'Fallados'], datasets: [{ data: datosPenLanz, backgroundColor: ['#2df2c1', '#cc2a2a'], borderColor: '#111', borderWidth: 3 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: soloGraficos ? { display: false } : { color: '#111', font: { weight: 'bold' }, display: 'function(context) { return context.dataset.data[context.dataIndex] > 0; }' } } } });

        const penalesGolesEnContra = s.penalesRecibidos - s.penalesAtajados;
        const datosPenAtaj = soloGraficos ? proporciones([s.penalesAtajados, penalesGolesEnContra > 0 ? penalesGolesEnContra : 0]) : [s.penalesAtajados, penalesGolesEnContra > 0 ? penalesGolesEnContra : 0];
        grafico('m_chartPenalesAtajados', { type: 'doughnut', data: { labels: ['Atajados', 'Goles Recibidos'], datasets: [{ data: datosPenAtaj, backgroundColor: ['#3498db', '#cc2a2a'], borderColor: '#111', borderWidth: 3 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: soloGraficos ? { display: false } : { color: '#111', font: { weight: 'bold' }, display: 'function(context) { return context.dataset.data[context.dataIndex] > 0; }' } } } });

        const pG = parseFloat(s.promGoles) * 16.5, pA = parseFloat(s.promAsist) * 12, pAt = parseFloat(s.promAtajadas) * 1.5, pD = parseFloat(s.promDefensas) * 0.6 + parseFloat(s.promDespejes) * 2; // copia de perfil.html
        const total = pG + pA + pAt + pD;
        if (total > 0) {
            if (!soloGraficos) {
                $('m_atkPct').textContent = (((pG + pA) / total) * 100).toFixed(1);
                $('m_defPct').textContent = (((pAt + pD) / total) * 100).toFixed(1);
            }
            const orden = [{ name: 'goles', value: pG }, { name: 'asistencias', value: pA }, { name: 'atajadas', value: pAt }, { name: 'intercepciones', value: pD }].sort((a, b) => b.value - a.value);
            const top1 = orden[0].name, top2 = orden[1].name;
            let posicion = 'Sin definir';
            if (top1 === 'goles') posicion = top2 === 'asistencias' ? 'Puntero' : top2 === 'intercepciones' ? 'Delantero' : 'Poli';
            else if (top1 === 'asistencias') posicion = top2 === 'goles' ? 'Medio ofensivo' : top2 === 'intercepciones' ? 'Pivote' : 'Poli';
            else if (top1 === 'intercepciones') posicion = top2 === 'goles' ? 'Medio' : 'Defensa';
            else if (top1 === 'atajadas') posicion = top2 === 'goles' ? 'Poli' : 'Arquero';
            $('m_position').textContent = posicion;
            const datosPie = soloGraficos ? proporciones([pG, pA, pAt, pD]) : [Math.round((pG / total) * 100), Math.round((pA / total) * 100), Math.round((pAt / total) * 100), Math.round((pD / total) * 100)];
            grafico('m_chartPie', { type: 'pie', data: { labels: ['Goles', 'Asistencias', 'Atajadas', 'Recup. y despejes'], datasets: [{ data: datosPie, backgroundColor: ['#8b1515', '#10af10', '#611161', '#2222a7'], borderColor: '#111', borderWidth: 2 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: soloGraficos ? { display: false } : { color: '#fff', font: { weight: 'bold' }, formatter: "function(value) { return value.toString().concat('%'); }", display: 'function(context) { return context.dataset.data[context.dataIndex] > 0; }' } } } });
        } else {
            $('m_position').textContent = 'Sin definir';
        }
    }

    window.ToroPerfil = { abrir, cerrar, rango };
})();

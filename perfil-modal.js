// Ficha de un jugador en una ventana (la de rankings.html), compartida: rankings.html e impostor.html.
// ToroPerfil.abrir(numericId, { temporada }) la abre con los datos de /get-player/:id. Estilos: styles.css, sección 9 (.perfil-modal).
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
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-shoe-prints"></i> Pases</h4><p>Precisión: <strong id="m_passPct" style="color: #2df2c1;">0%</strong></p><img id="m_chartPases" src="" alt="Gráfico de pases"></div>
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-balance-scale"></i> Estilo: <span id="m_position" style="color:white;">...</span></h4><p>⚔️ Atq: <span id="m_atkPct">0</span>% | 🛡️ Def: <span id="m_defPct">0</span>%</p><img id="m_chartPie" src="" alt="Gráfico de estilo"></div>
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-clock-rotate-left"></i> Historial</h4><p>Distribución de resultados.</p><img id="m_chartDoughnut" src="" alt="Gráfico de resultados"></div>
                </div>
                <div class="modal-charts-grid three-cols">
                    <div class="chart-box-inner"><h4><i class="fa-solid fa-crosshairs"></i> Tiros</h4><p>Efectividad: <strong id="m_golesTirosPct" style="color: #2df2c1;">0%</strong> | Al arco: <strong id="m_golesArcoPct" style="color: #2df2c1;">0%</strong></p><img id="m_chartTiros" src="" alt="Gráfico de Tiros"></div>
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
        if (!capa) armar();
        capa.style.display = 'flex';
        $('m_name').textContent = 'Cargando...';
        $('m_charts').style.display = 'none';
        $('m_noChartsMsg').style.display = 'none';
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
            const discord = p.discordName || (p.discordId ? `ID: ${p.discordId}` : '');
            if (discord) {
                const i = document.createElement('i');
                i.className = 'fa-brands fa-discord';
                dLabel.replaceChildren(i, ` ${discord}`);
                dLabel.style.display = 'inline-block';
            } else dLabel.style.display = 'none';
            $('m_name').textContent = p.name;
            $('m_id').textContent = p.numericId;

            const v = campo => (temporada ? p[`temp_${campo}`] : p[campo]) || 0;
            const part = v('partidos'), ganados = v('ganados'), perdidos = v('perdidos'), mvps = v('mvps'), puntaje = v('puntajeTotal');
            const goles = v('golesAnotados'), asist = v('asistencias'), recup = v('intercepciones'), pasesC = v('pasesCompletados'), pasesP = v('pasesPerdidos');
            const golesTiroLibre = v('golesTiroLibre'), golesPenal = v('golesPenal'), penalesLanzados = v('penalesLanzados');
            const atajadas = v('atajadas'), partidos_gk = v('partidos_gk'), penalesAtajados = v('penalesAtajados'), penalesRecibidos = v('penalesRecibidos');
            const port0 = v('porteria_0'), golesRec = v('golesRecibidos'), tirosArco = v('tiros_arco'), tirosErrados = v('tiros_errados');
            const tirosTotales = tirosArco + tirosErrados;

            $('m_rankLabel').textContent = temporada ? 'Rango' : 'Puntos';
            $('m_rank').textContent = temporada ? rango(p.elo) : puntaje;

            const winRate = part > 0 ? ((ganados / part) * 100).toFixed(2) : 0;
            const promPuntos = part > 0 ? (puntaje / part).toFixed(1) : 0;
            const promGoles = part > 0 ? (goles / part).toFixed(2) : 0;
            const promAsist = part > 0 ? (asist / part).toFixed(2) : 0;
            const promAtajadas = partidos_gk > 0 ? (atajadas / partidos_gk).toFixed(2) : 0;
            const promDefensas = part > 0 ? (recup / part).toFixed(2) : 0;
            const promGolesRec = partidos_gk > 0 ? (golesRec / partidos_gk).toFixed(2) : 0;
            const pasesTotales = pasesC + pasesP;
            const precisionPases = pasesTotales > 0 ? ((pasesC / pasesTotales) * 100).toFixed(1) : 0;

            totales([['fa-calendar-check', 'Partidos', part], ['fa-check-circle', 'Victorias', ganados], ['fa-times-circle', 'Derrotas', perdidos],
                ['fa-medal', 'MVPs', mvps], ['fa-percent', 'WinRate', `${winRate}%`]]);
            filas('m_listEstadisticas', [['fa-star', 'Puntos', puntaje], ['fa-futbol', 'Goles Totales', goles], ['fa-crosshairs', 'Tiros Totales', tirosTotales],
                ['fa-handshake', 'Asistencias', asist], ['fa-right-left', 'Pases Completos', pasesC], ['fa-shield-halved', 'Recuperaciones', recup],
                ['fa-shoe-prints', 'Goles (Tiro Libre)', golesTiroLibre], ['fa-bullseye', 'Goles (Penal)', golesPenal], ['fa-person-running', 'Penales Lanzados', penalesLanzados]]);
            filas('m_listArquero', [['fa-calendar-check', 'Partidos (GK)', partidos_gk], ['fa-lock', 'Porterías en 0', port0], ['fa-hands', 'Atajadas', atajadas],
                ['fa-hand-sparkles', 'Atajadas p/p', promAtajadas], ['fa-times-circle', 'Goles Recibidos', golesRec], ['fa-chart-line', 'Goles Recib. p/p', promGolesRec],
                ['fa-hands-bound', 'Penales Atajados', penalesAtajados], ['fa-bullseye', 'Penales Recibidos', penalesRecibidos]]);
            filas('m_listPromedios', [['fa-star', 'Puntos', `${promPuntos} p/p`], ['fa-futbol', 'Goles', `${promGoles} g/p`], ['fa-handshake', 'Asistencias', `${promAsist} a/p`],
                ['fa-right-left', 'Pases', `${pasesC} ✅ / ${pasesP} ❌`], ['fa-crosshairs', 'Tiros', `${tirosArco} ✅ / ${tirosErrados} ❌`], ['fa-shield-halved', 'Recuperaciones', `${promDefensas} r/p`]]);

            if (part > 0) {
                graficos({ promGoles, promAsist, promAtajadas, promDefensas, ganados, perdidos, mvps, pasesC, pasesP, pasesTotales, precisionPases, golesPenal, penalesLanzados, penalesAtajados, penalesRecibidos, goles, tirosArco, tirosTotales });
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
    function graficos(s) {
        $('m_charts').style.display = 'block';
        $('m_noChartsMsg').style.display = 'none';
        $('m_passPct').textContent = s.precisionPases + '%';
        grafico('m_chartPases', { type: 'horizontalBar', data: { labels: ['Completados', 'Perdidos'], datasets: [{ data: [s.pasesC, s.pasesP], backgroundColor: ['#2df2c1', '#cc2a2a'], borderColor: '#111', borderWidth: 2 }] }, options: { legend: { display: false }, scales: { xAxes: [{ ticks: { min: 0, max: s.pasesTotales > 0 ? s.pasesTotales : 1, fontColor: '#fff' }, gridLines: { color: 'rgba(255, 255, 255, 0.1)' } }], yAxes: [{ ticks: { fontColor: '#fff', fontSize: 13, fontStyle: 'bold' }, gridLines: { display: false } }] }, plugins: { datalabels: { color: '#111', font: { weight: 'bold', size: 14 }, align: 'center', formatter: 'function(value) { return value; }' } } } });

        // Misma copia en perfil.html: cámbialas juntas
        $('m_golesTirosPct').textContent = (s.tirosTotales > 0 ? ((s.goles / s.tirosTotales) * 100).toFixed(1) : 0) + '%';
        $('m_golesArcoPct').textContent = (s.tirosArco > 0 ? ((s.goles / s.tirosArco) * 100).toFixed(1) : 0) + '%';
        // yAxes stacked sin xAxes stacked: las barras de un mismo renglón se superponen en lugar de sumarse
        grafico('m_chartTiros', { type: 'horizontalBar', data: { labels: ['Totales', 'Al arco'], datasets: [{ label: 'Goles', data: [s.goles, s.goles], backgroundColor: '#2df2c1', borderColor: '#111', borderWidth: 2 }, { label: 'Tiros', data: [s.tirosTotales, s.tirosArco], backgroundColor: '#cc2a2a', borderColor: '#111', borderWidth: 2, datalabels: { anchor: 'end', align: 'start' } }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, scales: { xAxes: [{ ticks: { min: 0, max: s.tirosTotales > 0 ? s.tirosTotales : 1, fontColor: '#fff' }, gridLines: { color: 'rgba(255, 255, 255, 0.1)' } }], yAxes: [{ stacked: true, ticks: { fontColor: '#fff', fontSize: 13, fontStyle: 'bold' }, gridLines: { display: false } }] }, plugins: { datalabels: { color: '#111', font: { weight: 'bold', size: 14 }, align: 'center', formatter: 'function(value) { return value; }' } } } });

        grafico('m_chartDoughnut', { type: 'doughnut', data: { labels: ['Victorias', 'Derrotas', 'MVPs'], datasets: [{ data: [s.ganados, s.perdidos, s.mvps], backgroundColor: ['#10af10', '#8b1515', '#D3A778'], borderColor: '#111', borderWidth: 3 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: { color: '#fff', font: { weight: 'bold' } } } } });

        const penalesFallados = s.penalesLanzados - s.golesPenal;
        grafico('m_chartPenalesLanzados', { type: 'doughnut', data: { labels: ['Convertidos', 'Fallados'], datasets: [{ data: [s.golesPenal, penalesFallados > 0 ? penalesFallados : 0], backgroundColor: ['#2df2c1', '#cc2a2a'], borderColor: '#111', borderWidth: 3 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: { color: '#111', font: { weight: 'bold' }, display: 'function(context) { return context.dataset.data[context.dataIndex] > 0; }' } } } });

        const penalesGolesEnContra = s.penalesRecibidos - s.penalesAtajados;
        grafico('m_chartPenalesAtajados', { type: 'doughnut', data: { labels: ['Atajados', 'Goles Recibidos'], datasets: [{ data: [s.penalesAtajados, penalesGolesEnContra > 0 ? penalesGolesEnContra : 0], backgroundColor: ['#3498db', '#cc2a2a'], borderColor: '#111', borderWidth: 3 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: { color: '#111', font: { weight: 'bold' }, display: 'function(context) { return context.dataset.data[context.dataIndex] > 0; }' } } } });

        const pG = parseFloat(s.promGoles) * 16.5, pA = parseFloat(s.promAsist) * 12, pAt = parseFloat(s.promAtajadas) * 1.5, pD = parseFloat(s.promDefensas) * 1;
        const total = pG + pA + pAt + pD;
        if (total > 0) {
            $('m_atkPct').textContent = (((pG + pA) / total) * 100).toFixed(1);
            $('m_defPct').textContent = (((pAt + pD) / total) * 100).toFixed(1);
            const orden = [{ name: 'goles', value: pG }, { name: 'asistencias', value: pA }, { name: 'atajadas', value: pAt }, { name: 'intercepciones', value: pD }].sort((a, b) => b.value - a.value);
            const top1 = orden[0].name, top2 = orden[1].name;
            let posicion = 'Sin definir';
            if (top1 === 'goles') posicion = top2 === 'asistencias' ? 'Puntero' : top2 === 'intercepciones' ? 'Delantero' : 'Poli';
            else if (top1 === 'asistencias') posicion = top2 === 'goles' ? 'Medio ofensivo' : top2 === 'intercepciones' ? 'Pivote' : 'Poli';
            else if (top1 === 'intercepciones') posicion = top2 === 'goles' ? 'Medio' : 'Defensa';
            else if (top1 === 'atajadas') posicion = top2 === 'goles' ? 'Poli' : 'Arquero';
            $('m_position').textContent = posicion;
            grafico('m_chartPie', { type: 'pie', data: { labels: ['Goles', 'Asistencias', 'Atajadas', 'Recuperaciones'], datasets: [{ data: [Math.round((pG / total) * 100), Math.round((pA / total) * 100), Math.round((pAt / total) * 100), Math.round((pD / total) * 100)], backgroundColor: ['#8b1515', '#10af10', '#611161', '#2222a7'], borderColor: '#111', borderWidth: 2 }] }, options: { legend: { position: 'bottom', labels: { fontColor: '#fff' } }, plugins: { datalabels: { color: '#fff', font: { weight: 'bold' }, formatter: "function(value) { return value.toString().concat('%'); }", display: 'function(context) { return context.dataset.data[context.dataIndex] > 0; }' } } } });
        }
    }

    window.ToroPerfil = { abrir, cerrar, rango };
})();

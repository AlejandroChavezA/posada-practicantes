/* Posada Navideña: copia de ../app.js con su propio diseño y sus propios datos (supabase/navidena.sql, función public.navidena).
   Vive en el mismo dominio que la de practicantes, por eso sus llaves de almacenamiento empiezan con «navidena-». */
(() => {
  'use strict';

  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  const main = $('#vista');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  /* Cada persona tiene un dibujo navideño que sale de su id: se ve al azar pero no cambia. Multiplicar por 7 (primo con 11)
     revuelve el orden, y dentro de cada grupo de 11 ids seguidos (0-10, 11-21…) no se repite ninguno. */
  const DIBUJOS = ['regalo', 'nieve', 'baston', 'oso', 'calcetin', 'arbol', 'jengibre', 'cascanueces', 'gorro', 'chocolate', 'duende'];
  const dibujo = (id) => DIBUJOS[(id * 7 + Math.floor(id / DIBUJOS.length) * 3) % DIBUJOS.length];

  const guardado = {
    leer(clave, defecto = null) { try { const v = JSON.parse(localStorage.getItem(clave)); return v == null ? defecto : v; } catch { return defecto; } },
    poner(clave, valor) { try { valor === null ? localStorage.removeItem(clave) : localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ } },
  };

  let estado = { evento: {}, categorias: [], personas: [] };
  let yo = guardado.leer('navidena-yo');           // { id, codigo, nombre } de quien usa este teléfono
  let pinAdmin = (() => { try { return sessionStorage.getItem('navidena-pin') || ''; } catch { return ''; } })();

  /* Todas las acciones van a la función public.navidena de Supabase (ver supabase/navidena.sql).
     Responde JSON; los errores llegan como { error, status } con el mismo formato que tenía api.php. */
  const CFG = window.POSADA_CONFIG || {};
  async function api(accion, datos, admin = false) {
    let r;
    try {
      r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/navidena`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey },
        body: JSON.stringify({ accion, datos: datos || {}, pin: admin ? pinAdmin : null }),
      });
    } catch { throw new Error('Sin conexión. Revisa tu internet e intenta de nuevo.'); }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw Object.assign(new Error('El servidor respondió algo raro. Intenta de nuevo.'), { status: r.status });
    if (j.error) throw Object.assign(new Error(j.error), { status: j.status || 422 });
    return j;
  }

  async function recargar() { estado = await api('estado'); pintarDock(); }

  let avisoT;
  function avisar(texto, error = false) {
    const a = $('#aviso');
    a.textContent = texto; a.className = `aviso${error ? ' error' : ''}`; a.hidden = false;
    clearTimeout(avisoT); avisoT = setTimeout(() => { a.hidden = true; }, 3600);
  }

  /* Botón que pide un segundo toque para confirmar (sin diálogos del navegador). */
  function dobleToque(boton, accion) {
    const original = boton.innerHTML;
    let armado = false, t;
    boton.addEventListener('click', () => {
      if (!armado) {
        armado = true; boton.innerHTML = boton.dataset.confirma || '¿Seguro? Toca otra vez';
        t = setTimeout(() => { armado = false; boton.innerHTML = original; }, 3500);
        return;
      }
      clearTimeout(t); armado = false; boton.innerHTML = original; accion();
    });
  }

  /* ---------- Fechas ---------- */
  const ev = () => estado.evento;
  const sorteoHecho = () => ev().sorteo === '1';
  // El intercambio de tazas se prende y apaga desde Organización (evento.tazas = '1'); apagado, no aparece en ningún lado.
  const conTazas = () => ev().tazas === '1';
  function fechaEvento() { return new Date(`${ev().fecha}T${ev().hora || '00:00'}:00`); }
  const fmt = (op, d = fechaEvento()) => (isNaN(d) ? '' : new Intl.DateTimeFormat('es-MX', op).format(d));
  const fechaLarga = () => fmt({ weekday: 'long', day: 'numeric', month: 'long' });
  const fechaCorta = () => fmt({ weekday: 'short', day: 'numeric', month: 'short' });
  const horaTxt = () => fmt({ hour: 'numeric', minute: '2-digit' });
  /* Cuánto falta para la posada: { dias, horas, minutos } o { estado: 'empezo' | 'paso' } */
  function faltan() {
    const ms = fechaEvento() - new Date();
    if (isNaN(ms)) return null;
    if (ms <= 0) return { estado: ms > -6 * 3600000 ? 'empezo' : 'paso' };
    const min = Math.ceil(ms / 60000);
    return { dias: Math.floor(min / 1440), horas: Math.floor((min % 1440) / 60), minutos: min % 60 };
  }
  const diaTxt = (iso) => (iso ? fmt({ weekday: 'long', day: 'numeric', month: 'long' }, new Date(`${iso}T12:00:00`)) : '');
  const limiteTxt = () => diaTxt(ev().limite);
  const limiteTazasTxt = () => diaTxt(ev().limite_tazas);
  const despuesDelLimite = () => ev().limite && new Date() > new Date(`${ev().limite}T23:59:59`);

  function pintarDock() {
    const f = faltan();
    const cuenta = $('#cuenta'), txt = $('#cuenta-txt');
    if (!f) { cuenta.textContent = '--'; txt.textContent = 'fecha por confirmar'; }
    else if (f.estado === 'empezo') { cuenta.innerHTML = '<b>¡Ya empezó!</b>'; txt.textContent = `te esperamos · ${ev().lugar || ''}`; }
    else if (f.estado === 'paso') { cuenta.textContent = '¡Gracias!'; txt.textContent = 'por venir a la posada'; }
    else { cuenta.innerHTML = `${f.dias ? `<b>${f.dias}</b>d ` : ''}<b>${f.horas}</b>h <b>${f.minutos}</b>m`; txt.textContent = `para la posada · ${fechaCorta()} · ${horaTxt()}`; }
    pintarContador();

    const btn = $('#dock-accion');
    if (yo) { btn.href = '#mi'; btn.className = 'redondo'; btn.innerHTML = `${ic('yo')}<span>Mi registro</span>`; }
    else { btn.href = '#registro'; btn.className = 'redondo resalte'; btn.innerHTML = `${ic('mas')}<span>Me apunto</span>`; }
    $$('[data-titulo]').forEach((el) => { el.textContent = ev().titulo || 'Posada'; });
    document.title = ev().titulo || 'Posada';
  }

  /* ---------- Contadores (días, horas y minutos hasta una fecha) ---------- */
  const cierreTazas = () => (ev().limite_tazas ? new Date(`${ev().limite_tazas}T23:59:59`) : null);
  const tazasAbiertas = () => { const c = cierreTazas(); return !sorteoHecho() && c && !isNaN(c) && c > new Date(); };

  // img: [archivo, ancho, alto]; fin: el texto que queda cuando se llega a la fecha.
  function htmlContador({ tit, hasta, pie, img, fin, chico = false }) {
    const valido = hasta && !isNaN(hasta);
    return `
      <section class="contador${chico ? ' chico' : ''}" ${valido ? `data-hasta="${hasta.getTime()}"` : ''} data-fin="${esc(valido ? fin : 'Fecha por confirmar')}" aria-label="${esc(tit)}">
        ${img ? `<svg class="contador-santa cal" aria-hidden="true"><use href="#s-${img}"/></svg>` : ''}
        <div class="contador-cuerpo">
          <p class="contador-tit">${esc(tit)}</p>
          <div class="contador-cifras">
            <div><b data-c="dias">--</b><span>días</span></div>
            <div><b data-c="horas">--</b><span>horas</span></div>
            <div><b data-c="minutos">--</b><span>minutos</span></div>
          </div>
          ${pie ? `<p class="contador-pie">${esc(pie)}</p>` : ''}
        </div>
      </section>`;
  }

  function pintarContador() {
    const nombres = { dias: ['día', 'días'], horas: ['hora', 'horas'], minutos: ['minuto', 'minutos'] };
    $$('.contador').forEach((caja) => {
      const ms = Number(caja.dataset.hasta) - Date.now();
      if (!(ms > 0)) {
        caja.querySelector('.contador-cifras').innerHTML = `<p class="contador-fin">${esc(caja.dataset.fin)}</p>`;
        return;
      }
      const min = Math.ceil(ms / 60000);
      const v = { dias: Math.floor(min / 1440), horas: Math.floor((min % 1440) / 60), minutos: min % 60 };
      for (const [clave, [uno, varios]] of Object.entries(nombres)) {
        const b = caja.querySelector(`[data-c="${clave}"]`);
        if (!b) continue;
        b.textContent = String(v[clave]).padStart(2, '0');
        b.nextElementSibling.textContent = v[clave] === 1 ? uno : varios;
      }
    });
  }

  /* ---------- Rutas ---------- */
  const rutas = {
    inicio: ['Invitación', vistaInvitacion],
    registro: ['Me apunto', vistaRegistro],
    tazas: ['Intercambio de tazas', vistaTazas],
    comida: ['¿Qué llevo?', vistaComida],
    mi: ['Mi registro', vistaMi],
    admin: ['Organización', vistaAdmin],
  };
  // Rutas viejas que ahora viven dentro de la invitación; las que tienen sección hacen scroll hasta ella.
  const alias = { invitacion: null, lugar: 'sec-lugar', lista: 'sec-lista' };

  function ir() {
    let clave = location.hash.slice(1);
    const ancla = alias[clave] || null;
    if (!rutas[clave] || (clave === 'tazas' && !conTazas())) clave = 'inicio';
    const [titulo, vista] = rutas[clave];
    $('#titulo-vista').textContent = titulo;
    document.body.dataset.ruta = clave;   // en la invitación se esconde el encabezado (ver estilos.css)
    main.scrollTop = 0;
    vista();
    main.focus({ preventScroll: true });
    if (ancla) document.getElementById(ancla)?.scrollIntoView({ block: 'start' });
  }

  /* ---------- Invitación: el cartel navideño ---------- */
  // Calcomanías alrededor del cartel: [símbolo, izquierda %, arriba %, ancho, giro]
  const calcomanias = () =>
    [['pinata', -1, 42, 'var(--t-pinata)', -12], ['regalo', 84, 52, 'var(--t-regalo)', 8],
     ['baston', 5, 66, 'var(--t-baston)', -10],
     ['estrella', 4, 21, '16px', 0], ['estrella', 90, 45, '20px', 12], ['estrella', 3, 55, '14px', 0], ['estrella', 91, 66, '16px', 0],
     ['estrella', 5, 84, '18px', 8], ['estrella', 89, 92, '15px', 0]]
      .map(([s, x, y, w, r]) => `<svg class="sticker s-${s}" style="--x:${x}%;--y:${y}%;--w:${w};--r:${r}deg" aria-hidden="true"><use href="#s-${s}"/></svg>`).join('');

  // Stickers (fotos sin fondo) pegados a las orillas de una sección: [foto, ancho, alto, dónde, alto CSS, giro].
  // dónde: 'ar iz' | 'ar de' (asoman por arriba), 'ab iz' | 'ab de' (asoman por abajo); 'lado' los saca a los lados en pantallas anchas.
  const pegar = (lista) => lista.map(([f, w, h, donde, alto, g]) =>
    `<img class="pega ${donde}" src="../img/navidena/${f}.webp" alt="" width="${w}" height="${h}" loading="lazy" style="--h:${alto};--g:${g}deg">`).join('');

  function vistaInvitacion() {
    const e = ev();
    const p = estado.personas;
    const d = fechaEvento();
    const enTazas = p.filter((x) => x.intercambio).length;
    const libres = estado.categorias.reduce((s, c) => s + (c.cupo > 0 ? Math.max(0, c.cupo - c.ocupados) : 0), 0);
    const mapa = e.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.direccion || e.lugar)}`;
    main.innerHTML = `
      <svg class="guirnalda izq" aria-hidden="true"><use href="#s-guirnalda"/></svg>
      <svg class="guirnalda der" aria-hidden="true"><use href="#s-guirnalda"/></svg>
      <svg class="mono-centro" aria-hidden="true"><use href="#s-mono"/></svg>
      <div class="contenido">
        <section class="cartel-nav">
          ${calcomanias()}
          <img class="foto f-hamster" src="../img/navidena/hamster.webp" alt="" width="248" height="348">
          <img class="foto f-gato" src="../img/navidena/gato.webp" alt="" width="193" height="212">
          <!-- El título es el recorte de la invitación original, para conservar sus letras; lo demás es texto -->
          <h1 class="titulo-img"><img src="../img/navidena/titulo.webp" alt="${esc(e.titulo)}" width="588" height="339"></h1>
          <div class="cuando">
            ${isNaN(d) ? '<p><b>Fecha por confirmar</b></p>' : `<p><span>${esc(fmt({ weekday: 'long' }))}</span><b>${d.getDate()} de ${esc(fmt({ month: 'long' }))}</b></p>
            <i aria-hidden="true"></i>
            <p><span>A las</span><b>${esc(horaTxt())}</b></p>`}
          </div>
          <p class="donde"><img class="casita" src="../img/navidena/casita.webp" alt="" width="68" height="102">${ic('pin')}<span>${esc(e.lugar || 'Lugar por confirmar')}</span></p>
          ${e.invitacion ? `<p class="lema">${esc(e.invitacion)}</p>` : ''}
          <svg class="ondita" viewBox="0 0 120 12" aria-hidden="true"><path d="M3 8Q17 2 31 7T60 7T89 7T117 6"/></svg>
          <div class="acciones-inv">
            ${yo
              ? (conTazas() && sorteoHecho() ? `<a class="boton" href="#mi">${ic('regalo')} Girar mi ruleta</a>` : `<a class="boton" href="#mi">${ic('yo')} Ver mi registro</a>`)
              : `<a class="boton" href="#registro">${ic('mas')} Me apunto</a>
                 <a class="boton claro" href="#mi">${ic('yo')} Ya me apunté</a>`}
          </div>
          <div class="fotos-abajo" aria-hidden="true">
            <img class="f-senora" src="../img/navidena/senora.webp" alt="" width="315" height="379">
            <img class="f-perro" src="../img/navidena/perro.webp" alt="" width="233" height="266">
            <img class="f-grinch" src="../img/navidena/grinch.webp" alt="" width="403" height="473">
          </div>
        </section>

        ${conTazas() && sorteoHecho() ? `
        <a class="aviso-sorteo" href="#mi">
          <span class="aviso-sorteo-img"><svg class="cal " aria-hidden="true"><use href="#s-regalo"/></svg></span>
          <span class="seccion-txt"><b>¡Ya se hizo el sorteo!</b><small>Entra con tu clave y gira la ruleta para ver quién te tocó.</small></span>
          ${ic('flecha')}
        </a>` : ''}

        ${conTazas() && tazasAbiertas() ? htmlContador({ tit: 'Cierre de tazas en', hasta: cierreTazas(), pie: `Entra al intercambio a más tardar el ${limiteTazasTxt()}`, img: 'taza', fin: 'Ya cerró el registro a las tazas', chico: true }) : ''}

        <nav class="secciones ${conTazas() ? '' : 'una'}" aria-label="Más de la posada">
          ${pegar([['perritos', 466, 391, 'ar iz lado', 'clamp(84px, 22vw, 170px)', -6], ['gato-lentes', 276, 440, 'ar de lado', 'clamp(104px, 27vw, 210px)', 5]])}
          ${conTazas() ? `          <a class="seccion" href="#tazas">
            <svg class="cal seccion-img" aria-hidden="true"><use href="#s-taza"/></svg>
            <span class="seccion-txt"><b>Intercambio de tazas</b><small>${sorteoHecho() ? '<b>Sorteo listo</b>: ve a quién le regalas' : `<b>${enTazas}</b> participan · $${esc(e.presupuesto)}`}</small></span>
            ${ic('flecha')}
          </a>` : ''}
          <a class="seccion" href="#comida">
            <svg class="cal seccion-img" aria-hidden="true"><use href="#s-olla"/></svg>
            <span class="seccion-txt"><b>¿Qué llevo?</b><small>${libres ? `Quedan <b>${libres}</b> lugares en la comida` : 'Todo cubierto'}</small></span>
            ${ic('flecha')}
          </a>
        </nav>

        <section class="tarjeta" id="sec-lugar">
          ${pegar([['grinch-santa', 555, 440, 'ar de', 'clamp(100px, 26vw, 200px)', 4], ['reno', 206, 340, 'ab iz', 'clamp(84px, 21vw, 140px)', -7]])}
          <h2>Lugar y fecha</h2>
          <div class="datos-lugar">
            <div class="dato">${ic('cal')}<span><small>Fecha</small><b>${esc(fechaLarga() || 'Por confirmar')}</b></span></div>
            <div class="dato">${ic('reloj')}<span><small>Hora</small><b>${esc(horaTxt() || 'Por confirmar')}</b></span></div>
            <div class="dato">${ic('pin')}<span><small>Lugar</small><b>${esc(e.lugar || 'Por confirmar')}</b>${e.direccion ? `<em>${esc(e.direccion)}</em>` : ''}</span></div>
          </div>
          <div class="rejilla-2">
            <a class="boton" href="${esc(mapa)}" target="_blank" rel="noopener">${ic('pin')} Abrir en mapas</a>
            <button class="boton claro" id="ics">${ic('cal')} Guardar en calendario</button>
          </div>
        </section>

        <section class="tarjeta" id="sec-lista">
          ${pegar([['oficina', 462, 440, 'ar de', 'clamp(100px, 26vw, 200px)', -3], ['munecos', 392, 282, 'ab iz', 'clamp(70px, 18vw, 130px)', 5], ['chayanne', 298, 380, 'ab de', 'clamp(84px, 21vw, 140px)', 8]])}
          <h2>Quién va</h2>
          <div class="cifras">
            <div class="cifra"><b class="num">${p.length}</b><span>${p.length === 1 ? 'apuntado' : 'apuntados'}</span></div>
            ${conTazas() ? `<div class="cifra"><b class="num">${enTazas}</b><span>en el intercambio</span></div>` : ''}
            <div class="cifra"><b class="num">${p.filter((x) => x.categoria_id).length}</b><span>ya saben qué llevar</span></div>
          </div>
          ${p.length ? `<div class="rejilla-personas">${p.map((x) => `
            <div class="persona">
              <span class="avatar"><img src="../img/dibujos/${dibujo(x.id)}.png" alt="" loading="lazy"></span>
              <span class="info"><b>${esc(x.nombre)}</b><small>${x.categoria_id ? esc(x.platillo || nombreCategoria(x.categoria_id)) : 'Aún no sabe qué llevar'}</small></span>
              ${conTazas() && x.intercambio ? `<span class="marcas"><span class="chip" title="Entra al intercambio">${ic('taza')}</span></span>` : ''}
            </div>`).join('')}</div>`
          : `<p class="suave">Todavía no hay nadie apuntado.</p>${yo ? '' : `<a class="boton" href="#registro">${ic('mas')} Ser la primera persona</a>`}`}
        </section>

        <div class="final" aria-hidden="true">
          <img class="pega-suelta" src="../img/navidena/gatito.webp" alt="" width="125" height="150" loading="lazy" style="--h:clamp(76px, 19vw, 120px);--g:-8deg">
          <svg class="cal cheers"><use href="#s-pinata"/></svg>
          <img class="pega-suelta" src="../img/navidena/copas.webp" alt="" width="107" height="107" loading="lazy" style="--h:clamp(60px, 15vw, 96px);--g:10deg">
        </div>
        <p class="pie"><a href="#admin">Organización</a></p>
      </div>`;
    $('#ics').addEventListener('click', descargarIcs);
    pintarContador();
  }

  /* ---------- Formulario compartido (registro y edición) ---------- */
  function htmlFormulario(f, { conNombre }) {
    const bloqueado = sorteoHecho() && !f.enSorteo;
    return `
      ${conNombre ? `
      <label class="campo"><span>Tu nombre</span><small>Nombre y apellido, como te conocen en la planta.</small>
        <input class="entrada" name="nombre" maxlength="60" autocomplete="name" value="${esc(f.nombre)}" required></label>` : ''}

      ${conTazas() ? `
      <div class="campo"><span>¿Entras al intercambio de tazas?</span>
        ${bloqueado
          ? `<div class="nota alerta">${ic('taza')}<span>El sorteo ya se hizo. Si quieres entrar, avísale a quien organiza para repetirlo.</span></div>`
          : `<small>Presupuesto: $${esc(ev().presupuesto)}. El sistema sortea a quién le regalas.${ev().limite_tazas ? ` Entra a más tardar el ${esc(limiteTazasTxt())}.` : ''}</small>
             <div class="opciones dos">
               <button type="button" class="opcion centro" data-intercambio="1" aria-pressed="${f.intercambio}"><b>Sí, entro</b></button>
               <button type="button" class="opcion centro" data-intercambio="0" aria-pressed="${!f.intercambio}"><b>No esta vez</b></button>
             </div>`}
      </div>

      <label class="campo" data-bloque-pista ${f.intercambio && !bloqueado ? '' : 'hidden'}><span>Pistas para quien te regale</span>
        <small>¿Café o té? Colores, series, algo que te guste. Solo lo verá tu amigo secreto.</small>
        <textarea class="entrada" name="pista" maxlength="200" placeholder="Ej. Tomo mucho té, me gusta el verde y los gatos">${esc(f.pista)}</textarea></label>` : ''}

      <div class="campo"><span>¿Qué vas a llevar a la comida?</span>
        <small>Elige una categoría; las que ya se llenaron aparecen apagadas.</small>
        <div class="opciones">
          ${estado.categorias.map((c) => {
            const lleno = c.cupo > 0 && c.ocupados >= c.cupo && f.categoriaOriginal !== c.id;
            const quedan = c.cupo > 0 ? `${Math.max(0, c.cupo - c.ocupados)} de ${c.cupo} libres` : 'Sin límite';
            return `<button type="button" class="opcion" data-categoria="${c.id}" aria-pressed="${f.categoria_id === c.id}" ${lleno ? 'disabled' : ''}>
              <b>${esc(c.nombre)}</b><small>${lleno ? 'Completo' : quedan}</small></button>`;
          }).join('')}
          <button type="button" class="opcion" data-categoria="" aria-pressed="${!f.categoria_id}"><b>Aún no sé</b><small>Lo decido después</small></button>
        </div>
      </div>

      <label class="campo" data-bloque-platillo ${f.categoria_id ? '' : 'hidden'}><span>¿Qué exactamente?</span>
        <input class="entrada" name="platillo" maxlength="80" value="${esc(f.platillo)}" placeholder="Ej. Tamales de rajas, refresco de 3 L, vasos"></label>`;
  }

  function enlazarFormulario(raiz, f) {
    $$('[data-intercambio]', raiz).forEach((b) => b.addEventListener('click', () => {
      f.intercambio = b.dataset.intercambio === '1';
      $$('[data-intercambio]', raiz).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('[data-bloque-pista]', raiz).hidden = !f.intercambio;
    }));
    $$('[data-categoria]', raiz).forEach((b) => b.addEventListener('click', () => {
      f.categoria_id = b.dataset.categoria ? Number(b.dataset.categoria) : null;
      $$('[data-categoria]', raiz).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('[data-bloque-platillo]', raiz).hidden = !f.categoria_id;
      if (f.categoria_id) $('[name=platillo]', raiz).focus();
    }));
    $$('input[name], textarea[name]', raiz).forEach((el) => el.addEventListener('input', () => { f[el.name] = el.value; }));
  }

  const nombreCategoria = (id) => estado.categorias.find((c) => c.id === id)?.nombre || '';

  /* ---------- Registro ---------- */
  let formReg = null;
  function vistaRegistro() {
    if (yo) {
      main.innerHTML = `<div class="contenido angosto"><div class="tarjeta">
        <h2>Ya estás apuntado</h2><p class="suave">En este teléfono estás registrado como <b>${esc(yo.nombre)}</b>.</p>
        <a class="boton" href="#mi">${ic('yo')} Ir a mi registro</a></div></div>`;
      return;
    }
    formReg ||= { nombre: '', intercambio: !sorteoHecho(), pista: '', categoria_id: null, platillo: '', enSorteo: false, categoriaOriginal: null };
    const f = formReg;
    main.innerHTML = `
      <div class="contenido angosto">
        ${despuesDelLimite() ? `<div class="nota alerta">${ic('reloj')}<span>La fecha límite era el ${esc(limiteTxt())}. Aún puedes apuntarte, pero avísale a quien organiza.</span></div>` : ''}
        ${estado.personas.length ? `<div class="nota">${ic('yo')}<span>¿Ya te apuntaste en otro teléfono o navegador? <a href="#mi"><b>Entra con tu nombre y clave</b></a> para cambiar lo que llevas.</span></div>` : ''}
        <form class="tarjeta" id="form-reg" novalidate>
          <h2>Me apunto a la posada</h2>
          ${htmlFormulario(f, { conNombre: true })}
          <p class="error-txt" id="err"></p>
          <button class="boton" type="submit">Revisar mis datos ${ic('flecha')}</button>
        </form>
      </div>`;
    const form = $('#form-reg');
    enlazarFormulario(form, f);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (f.nombre.trim().length < 2) { $('#err').textContent = 'Escribe tu nombre.'; $('[name=nombre]').focus(); return; }
      if (f.categoria_id && !f.platillo.trim()) { $('#err').textContent = 'Dinos qué vas a llevar o elige «Aún no sé».'; $('[name=platillo]').focus(); return; }
      confirmarRegistro(f);
    });
  }

  function confirmarRegistro(f) {
    main.innerHTML = `
      <div class="contenido angosto"><div class="tarjeta">
        <h2>¿Todo bien?</h2>
        <ul class="lista">
          <li>${ic('yo')} <b>${esc(f.nombre.trim())}</b></li>
          ${conTazas() ? `<li>${ic('taza')} ${f.intercambio ? 'Entro al intercambio de tazas' : 'No entro al intercambio'}</li>` : ''}
          <li>${ic('olla')} ${f.categoria_id ? `${esc(f.platillo)} <span class="quien">${esc(nombreCategoria(f.categoria_id))}</span>` : 'Aún no sé qué llevar'}</li>
        </ul>
        <p class="error-txt" id="err"></p>
        <div class="rejilla-2">
          <button class="boton claro" id="volver">Corregir</button>
          <button class="boton resalte" id="enviar">${ic('check')} Confirmar</button>
        </div>
      </div></div>`;
    $('#volver').addEventListener('click', vistaRegistro);
    $('#enviar').addEventListener('click', async (e) => {
      const boton = e.currentTarget;
      boton.disabled = true;
      try {
        const r = await api('registrar', { nombre: f.nombre, intercambio: conTazas() && f.intercambio, pista: conTazas() && f.intercambio ? f.pista : '', categoria_id: f.categoria_id, platillo: f.platillo });
        yo = { id: r.id, codigo: r.codigo, nombre: r.nombre };
        guardado.poner('navidena-yo', yo);
        formReg = null;
        await recargar();
        registroListo(r);
      } catch (err) {
        $('#err').textContent = err.message; boton.disabled = false;
        await recargar().catch(() => {});
      }
    });
  }

  function registroListo(r) {
    main.innerHTML = `
      <div class="contenido angosto">
        <svg class="cal adorno centro" aria-hidden="true"><use href="#s-regalo"/></svg>
        <div class="revela">
          <span class="ic">${ic('check')}</span>
          <small>¡Listo, ${esc(r.nombre.split(' ')[0])}! Ya estás apuntado. Folio #${String(r.id).padStart(3, '0')}</small>
          <small>Tu clave es</small>
          <div class="clave num">${esc(r.codigo)}</div>
          <p class="pista">Anótala o tómale captura. La necesitas para ver a quién le regalas tu taza desde otro teléfono o para cambiar lo que llevas.</p>
        </div>
        <div class="rejilla-2">
          <a class="boton claro" href="#comida">${ic('olla')} Ver la comida</a>
          <a class="boton" href="#mi">${ic('yo')} Mi registro</a>
        </div>
      </div>`;
  }

  /* ---------- Intercambio de tazas ---------- */
  function vistaTazas() {
    const e = ev();
    const enTazas = estado.personas.filter((p) => p.intercambio);
    const reglas = (e.reglas || '').split('\n').map((x) => x.trim()).filter(Boolean);
    main.innerHTML = `
      <div class="contenido">
        ${!sorteoHecho() && cierreTazas() ? htmlContador({ tit: 'Cierre de tazas en', hasta: cierreTazas(), pie: `Apúntate al intercambio a más tardar el ${limiteTazasTxt()} (11:59 p.m.)`, img: 'taza', fin: 'Ya cerró el registro a las tazas. Si te faltó, avísale a quien organiza.' }) : ''}
        <div class="cifras">
          <div class="cifra"><b class="num">${enTazas.length}</b><span>personas participan</span></div>
          <div class="cifra"><b class="num clave">$${esc(e.presupuesto)}</b><span>presupuesto por taza</span></div>
          <div class="cifra"><b>${sorteoHecho() ? 'Listo' : 'Pendiente'}</b><span>sorteo de amigo secreto</span></div>
        </div>
        <div class="rejilla-2">
          <section class="tarjeta">
            <div class="fila entre"><h2>¿Cómo funciona?</h2><svg class="cal adorno" aria-hidden="true"><use href="#s-taza"/></svg></div>
            <ol class="reglas">
              <li>Te apuntas${e.limite_tazas ? ` a más tardar el <b>${esc(limiteTazasTxt())}</b>` : ''} y dejas pistas de lo que te gusta.</li>
              <li>Quien organiza hace el sorteo: a cada quien le toca alguien distinto, sin repetirse.</li>
              <li>Entras a «Mi registro» con tu clave y giras la ruleta para ver a quién le regalas.</li>
              ${reglas.map((r) => `<li>${esc(r)}</li>`).join('')}
            </ol>
            ${sorteoHecho()
              ? `<a class="boton resalte" href="#mi">${ic('regalo')} Girar mi ruleta</a>`
              : `<div class="nota">${ic('reloj')}<span>El sorteo todavía no se hace. Cuando esté listo, aquí mismo podrás ver a quién le toca tu taza.</span></div>
                 ${yo ? '' : `<a class="boton" href="#registro">${ic('mas')} Me apunto</a>`}`}
          </section>
          <section class="tarjeta">
            <h2>Participan</h2>
            ${enTazas.length
              ? `<div class="fila">${enTazas.map((p) => `<span class="chip">${ic('taza')} ${esc(p.nombre)}</span>`).join('')}</div>`
              : '<p class="suave">Todavía nadie. ¡Sé la primera persona!</p>'}
          </section>
        </div>
      </div>`;
    pintarContador();
  }

  /* ---------- Comida ---------- */
  function vistaComida() {
    const sinCategoria = estado.personas.filter((p) => !p.categoria_id);
    main.innerHTML = `
      <div class="contenido">
        <div class="fila entre">
          <p class="suave">Cada quien lleva algo para compartir. Revisa qué falta antes de elegir.</p>
          <a class="boton mini" href="${yo ? '#mi' : '#registro'}">${ic('mas')} ${yo ? 'Cambiar lo que llevo' : 'Apuntar lo que llevo'}</a>
        </div>
        <div class="rejilla-2">
          ${estado.categorias.map((c) => {
            const quienes = estado.personas.filter((p) => p.categoria_id === c.id);
            const pct = c.cupo > 0 ? Math.min(100, (c.ocupados / c.cupo) * 100) : (quienes.length ? 100 : 0);
            const vacios = c.cupo > 0 ? Math.max(0, c.cupo - quienes.length) : 0;
            return `<section class="tarjeta categoria">
              <div class="cat-cab"><b>${esc(c.nombre)}</b><span>${c.cupo > 0 ? `${c.ocupados} de ${c.cupo}` : plural(c.ocupados, 'persona', 'personas')}</span></div>
              <div class="barra${c.cupo > 0 && c.ocupados >= c.cupo ? ' lleno' : ''}"><i style="width:${pct}%"></i></div>
              <ul class="lista">
                ${quienes.map((p) => `<li>${esc(p.platillo || 'Por definir')}<span class="quien">${esc(p.nombre)}</span></li>`).join('')}
                ${Array.from({ length: Math.min(vacios, 3) }, () => '<li class="vacio">Lugar libre</li>').join('')}
                ${vacios > 3 ? `<li class="vacio">y ${vacios - 3} lugares más</li>` : ''}
              </ul>
            </section>`;
          }).join('')}
        </div>
        ${sinCategoria.length ? `<div class="nota">${ic('olla')}<span>${plural(sinCategoria.length, 'persona aún no decide', 'personas aún no deciden')} qué llevar.</span></div>` : ''}
      </div>`;
  }

  function descargarIcs() {
    const e = ev();
    const inicio = fechaEvento();
    if (isNaN(inicio)) return avisar('Aún no hay fecha confirmada.', true);
    const fin = new Date(inicio.getTime() + 4 * 3600000);
    const f = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
    const limpio = (s) => String(s || '').replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Posada//ES', 'BEGIN:VEVENT',
      `UID:posada-${e.fecha}@navidena`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(inicio)}`, `DTEND:${f(fin)}`,
      `SUMMARY:${limpio(e.titulo)}`, `LOCATION:${limpio([e.lugar, e.direccion].filter(Boolean).join(', '))}`,
      `DESCRIPTION:${limpio(conTazas() ? `Intercambio de tazas ($${e.presupuesto}). ${e.invitacion}` : e.invitacion)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'posada-navidena.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- Mi registro ---------- */
  async function vistaMi() {
    if (!yo) return vistaEntrar();
    main.innerHTML = '<div class="contenido angosto"><p class="suave">Cargando…</p></div>';
    let mio;
    try { mio = await api('mi', { id: yo.id, codigo: yo.codigo }); } catch (err) {
      if (err.status === 403) { yo = null; guardado.poner('navidena-yo', null); pintarDock(); return vistaEntrar(); }
      main.innerHTML = `<div class="contenido angosto"><div class="nota alerta">${ic('reloj')}<span>${esc(err.message)}</span></div></div>`;
      return;
    }
    const f = { intercambio: mio.intercambio, pista: mio.pista, categoria_id: mio.categoria_id, platillo: mio.platillo, enSorteo: mio.en_sorteo, categoriaOriginal: mio.categoria_id };
    let amigo = '';
    if (!conTazas()) {
      amigo = '';
    } else if (mio.amigo) {
      amigo = htmlRuleta(mio);
    } else if (mio.intercambio && sorteoHecho()) {
      amigo = `<div class="nota alerta">${ic('taza')}<span>Te apuntaste después del sorteo. Avísale a quien organiza para que lo repita contigo adentro.</span></div>`;
    } else if (mio.intercambio) {
      amigo = `<div class="nota">${ic('reloj')}<span>Estás en el intercambio. Cuando se haga el sorteo, aquí verás a quién le regalas.</span></div>`;
    }
    main.innerHTML = `
      <div class="contenido angosto">
        ${amigo}
        <form class="tarjeta" id="form-mi" novalidate>
          <div class="fila entre"><h2>${esc(mio.nombre)}</h2><span class="chip">Clave <b class="num">${esc(mio.codigo)}</b></span></div>
          ${htmlFormulario(f, { conNombre: false })}
          <p class="error-txt" id="err"></p>
          <button class="boton" type="submit">${ic('check')} Guardar cambios</button>
        </form>
        <div class="rejilla-2">
          <button class="boton claro" id="salir-tel">Salir de este teléfono</button>
          <button class="boton peligro" id="baja" data-confirma="¿Seguro? Toca otra vez">${ic('borrar')} Ya no podré ir</button>
        </div>
      </div>`;

    if (conTazas() && mio.amigo) enlazarRuleta(mio.amigo.nombre);

    const form = $('#form-mi');
    enlazarFormulario(form, f);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (f.categoria_id && !f.platillo.trim()) { $('#err').textContent = 'Dinos qué vas a llevar o elige «Aún no sé».'; return; }
      try {
        await api('actualizar', { id: yo.id, codigo: yo.codigo, intercambio: f.intercambio, pista: f.intercambio ? f.pista : '', categoria_id: f.categoria_id, platillo: f.platillo });
        await recargar();
        avisar('Listo, guardamos tus cambios.');
        vistaMi();
      } catch (err) { $('#err').textContent = err.message; await recargar().catch(() => {}); }
    });
    $('#salir-tel').addEventListener('click', () => {
      yo = null; guardado.poner('navidena-yo', null); pintarDock(); avisar('Saliste de este teléfono. Tu registro sigue guardado.'); location.hash = '#inicio';
    });
    dobleToque($('#baja'), async () => {
      try {
        await api('baja', { id: yo.id, codigo: yo.codigo });
        yo = null; guardado.poner('navidena-yo', null); await recargar();
        avisar('Te quitamos de la lista. ¡Te vamos a extrañar!'); location.hash = '#inicio';
      } catch (err) { avisar(err.message, true); }
    });
  }

  /* ---------- Ruleta del amigo secreto ----------
     Gira con los nombres del sorteo y siempre se detiene en la persona que te tocó (el resultado ya lo decidió el sorteo). */
  let ruleta = null;
  function htmlRuleta(mio) {
    const barajar = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const otros = barajar(estado.personas.filter((x) => x.en_sorteo && x.id !== mio.id && x.nombre !== mio.amigo.nombre).map((x) => x.nombre)).slice(0, 11);
    let nombres = barajar([mio.amigo.nombre, ...otros]);
    while (nombres.length < 6) nombres = nombres.concat(nombres);   // con pocos participantes, se repiten para que la rueda luzca
    const n = nombres.length, R = 90, seg = 360 / n;
    const punto = (ang, r) => { const a = ((ang - 90) * Math.PI) / 180; return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`; };
    const corto = (nom) => { const [a, b] = nom.trim().split(/\s+/); const t = b ? `${a} ${b[0]}.` : a; return t.length > 12 ? `${t.slice(0, 11)}…` : t; };
    const letra = n > 10 ? 8 : n > 7 ? 9.5 : 11;
    const gajos = nombres.map((nom, i) => {
      const tono = n % 2 && i === n - 1 ? 'c' : i % 2 ? 'b' : 'a';
      return `<path class="gajo-${tono}" d="M0 0L${punto(i * seg, R)}A${R} ${R} 0 0 1 ${punto((i + 1) * seg, R)}Z"/>
        <text class="txt-${tono}" font-size="${letra}" transform="rotate(${((i + 0.5) * seg - 90).toFixed(2)}) translate(${(R * 0.58).toFixed(1)} 0)">${esc(corto(nom))}</text>`;
    }).join('');
    const focos = Array.from({ length: 24 }, (_, i) => `<circle class="foco" r="1.7" cx="${punto(i * 15, 95).split(' ')[0]}" cy="${punto(i * 15, 95).split(' ')[1]}"/>`).join('');
    ruleta = { nombres, seg, giro: 0 };
    const pista = mio.amigo.pista ? `<b>Sus pistas:</b> ${esc(mio.amigo.pista)}` : 'No dejó pistas. ¡Sorpréndele!';
    return `
      <section class="ruleta">
        <svg class="cal ruleta-santa" aria-hidden="true"><use href="#s-gorro"/></svg>
        <h2>Tu ruleta</h2>
        <p class="suave">Gírala para ver a quién le regalas tu taza. Cuida que nadie esté viendo.</p>
        <div class="ruleta-rueda">
          <svg class="ruleta-giro" id="rueda" viewBox="-100 -100 200 200" aria-hidden="true">
            <circle class="borde-ruleta" r="99"/>${focos}${gajos}
            <circle class="centro-ruleta" r="15"/><use class="centro-chispa" href="#destello" x="-10" y="-10" width="20" height="20"/>
          </svg>
          <svg class="ruleta-flecha" viewBox="-100 -100 200 200" aria-hidden="true"><path d="M-11 -106H11L0 -80Z"/></svg>
        </div>
        <button class="boton" type="button" id="girar">${ic('regalo')} Girar la ruleta</button>
        <div class="revela" id="resultado" hidden aria-live="polite">
          <span class="ic">${ic('regalo')}</span>
          <small>Te tocó regalarle a</small>
          <div class="nombre">${esc(mio.amigo.nombre)}</div>
          <p class="pista">${pista}</p>
          <small>Es secreto: no le digas a nadie.</small>
        </div>
      </section>`;
  }

  function enlazarRuleta(nombreAmigo) {
    const rueda = $('#rueda'), boton = $('#girar'), resultado = $('#resultado');
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const objetivos = ruleta.nombres.map((x, i) => (x === nombreAmigo ? i : -1)).filter((i) => i >= 0);
    boton.addEventListener('click', () => {
      const i = objetivos[Math.floor(Math.random() * objetivos.length)];
      const centro = (i + 0.5) * ruleta.seg + (Math.random() - 0.5) * ruleta.seg * 0.6;
      // la flecha está arriba: el gajo elegido debe terminar en 0°, después de 6 vueltas completas
      ruleta.giro = Math.ceil(ruleta.giro / 360) * 360 + 360 * 6 + (360 - centro);
      resultado.hidden = true; boton.disabled = true; boton.textContent = 'Girando…';
      rueda.style.transform = `rotate(${ruleta.giro}deg)`;
      setTimeout(() => {
        resultado.hidden = false; boton.disabled = false; boton.innerHTML = `${ic('regalo')} Girar otra vez`;
        resultado.scrollIntoView({ block: 'nearest', behavior: reducido ? 'auto' : 'smooth' });
      }, reducido ? 60 : 5400);
    });
  }

  let tecladoFisico = null;
  /* Entrar con nombre + clave de 4 dígitos (teclado como el del kiosco) */
  function vistaEntrar() {
    const personas = estado.personas;
    if (!personas.length) {
      main.innerHTML = `<div class="contenido angosto"><div class="tarjeta"><h2>Aún no hay nadie apuntado</h2><a class="boton resalte" href="#registro">${ic('mas')} Me apunto</a></div></div>`;
      return;
    }
    let clave = '';
    main.innerHTML = `
      <div class="contenido angosto">
        <div class="tarjeta">
          <h2>Entra a tu registro</h2>
          <p class="suave">Elige tu nombre y escribe la clave de 4 números que te dimos al apuntarte.</p>
          <label class="campo"><span>Tu nombre</span>
            <select class="entrada" id="quien"><option value="">Elige tu nombre…</option>
              ${personas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}
            </select></label>
        </div>
        <div class="teclado-caja">
          <div class="casillas" aria-label="Clave">${'<div class="casilla"></div>'.repeat(4)}</div>
          <p class="error-txt" id="err"></p>
          <div class="teclado">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="tecla" data-n="${n}">${n}</button>`).join('')}
            <button class="tecla txt" data-borrar>Borrar</button><button class="tecla" data-n="0">0</button><button class="tecla txt" data-limpiar>Limpiar</button>
          </div>
        </div>
        <p class="pie">¿Olvidaste tu clave? Pídela a quien organiza. ¿No te has apuntado? <a href="#registro">Me apunto</a></p>
      </div>`;
    const pintar = () => $$('.casilla').forEach((c, i) => { c.textContent = clave[i] ? '•' : ''; c.classList.toggle('llena', !!clave[i]); });
    async function probar() {
      const id = Number($('#quien').value);
      if (!id) { $('#err').textContent = 'Primero elige tu nombre.'; clave = ''; pintar(); return; }
      try {
        const r = await api('mi', { id, codigo: clave });
        yo = { id: r.id, codigo: r.codigo, nombre: r.nombre }; guardado.poner('navidena-yo', yo); pintarDock(); vistaMi();
      } catch (err) { $('#err').textContent = err.message; clave = ''; pintar(); }
    }
    const teclear = (n) => { if (clave.length < 4) { clave += n; $('#err').textContent = ''; pintar(); if (clave.length === 4) probar(); } };
    $$('[data-n]').forEach((b) => b.addEventListener('click', () => teclear(b.dataset.n)));
    $('[data-borrar]').addEventListener('click', () => { clave = clave.slice(0, -1); pintar(); });
    $('[data-limpiar]').addEventListener('click', () => { clave = ''; pintar(); });
    if (tecladoFisico) main.removeEventListener('keydown', tecladoFisico);
    tecladoFisico = (e) => {
      if (location.hash !== '#mi' || yo) { main.removeEventListener('keydown', tecladoFisico); tecladoFisico = null; return; }
      if (e.target.tagName === 'SELECT') return;
      if (/^\d$/.test(e.key)) teclear(e.key);
      else if (e.key === 'Backspace') { clave = clave.slice(0, -1); pintar(); }
    };
    main.addEventListener('keydown', tecladoFisico);
  }

  /* ---------- Organización (admin) ---------- */
  async function vistaAdmin() {
    if (!pinAdmin) return vistaAdminPin();
    let datos;
    try { datos = await api('admin_ver', {}, true); } catch (err) {
      if (err.status === 403) { pinAdmin = ''; try { sessionStorage.removeItem('navidena-pin'); } catch {} return vistaAdminPin(err.message); }
      main.innerHTML = `<div class="contenido"><div class="nota alerta">${ic('reloj')}<span>${esc(err.message)}</span></div></div>`;
      return;
    }
    await recargar();
    const e = ev();
    const p = datos.personas;
    const enTazas = p.filter((x) => x.intercambio);
    const fuera = enTazas.filter((x) => !x.en_sorteo);
    let verAsignaciones = false;

    main.innerHTML = `
      <div class="contenido">
        <div class="cifras">
          <div class="cifra"><b class="num">${p.length}</b><span>apuntados</span></div>
          <div class="cifra"><b class="num">${enTazas.length}</b><span>en el intercambio</span></div>
          <div class="cifra"><b class="num">${p.filter((x) => x.categoria_id).length}</b><span>con comida asignada</span></div>
        </div>

        ${conTazas() ? `        <section class="tarjeta">
          <div class="fila entre"><h2>Sorteo de tazas</h2><span class="chip ${sorteoHecho() ? 'ok' : ''}">${sorteoHecho() ? `${ic('check')} Hecho` : 'Pendiente'}</span></div>
          ${sorteoHecho() && fuera.length ? `<div class="nota alerta">${ic('taza')}<span>${plural(fuera.length, 'persona entró', 'personas entraron')} al intercambio después del sorteo: ${esc(fuera.map((x) => x.nombre).join(', '))}. Repite el sorteo para incluirlas.</span></div>` : ''}
          <p class="suave chico">El sorteo arma un solo círculo: cada quien le regala a otra persona y nadie se toca a sí mismo. Repetirlo cambia todas las parejas.</p>
          <div class="fila">
            <button class="boton mini ${sorteoHecho() ? 'claro' : 'resalte'}" id="sortear" data-confirma="¿Seguro? Toca otra vez" ${enTazas.length < 3 ? 'disabled' : ''}>${ic('regalo')} ${sorteoHecho() ? 'Repetir sorteo' : 'Hacer sorteo'}</button>
            ${sorteoHecho() ? `<button class="boton mini peligro" id="deshacer" data-confirma="¿Seguro? Toca otra vez">Deshacer sorteo</button>` : ''}
          </div>
          ${enTazas.length < 3 ? '<p class="suave chico">Se necesitan al menos 3 personas en el intercambio.</p>' : ''}
        </section>` : ''}

        <section class="tarjeta">
          <div class="fila entre"><h2>Personas</h2>
            ${sorteoHecho() ? '<button class="boton mini claro" id="ver-asig">Mostrar a quién le regala cada quien</button>' : ''}</div>
          <p class="suave chico">Si alguien olvida su clave, aquí la puedes consultar.</p>
          <div class="tabla-env"><table>
            <thead><tr><th>Nombre</th><th>Clave</th><th>Taza</th><th>Lleva</th><th>Pistas</th><th class="col-asig" hidden>Le regala a</th><th></th></tr></thead>
            <tbody>${p.length ? p.map((x) => `<tr>
              <td><b>${esc(x.nombre)}</b></td>
              <td><span class="clave">${esc(x.codigo)}</span></td>
              <td>${x.intercambio ? (x.en_sorteo || !sorteoHecho() ? 'Sí' : 'Sí (fuera del sorteo)') : 'No'}</td>
              <td>${x.categoria_id ? `${esc(x.platillo)} <span class="suave">(${esc(nombreCategoria(x.categoria_id))})</span>` : '<span class="suave">—</span>'}</td>
              <td class="suave">${esc(x.pista) || '—'}</td>
              <td class="col-asig" hidden>${esc(x.regala_a || '—')}</td>
              <td><button class="boton mini peligro" data-borrar="${x.id}" data-confirma="¿Borrar?" aria-label="Borrar a ${esc(x.nombre)}">${ic('borrar')}</button></td>
            </tr>`).join('') : '<tr><td colspan="7" class="suave">Nadie se ha apuntado.</td></tr>'}</tbody>
          </table></div>
        </section>

        <div class="rejilla-2">
          <form class="tarjeta" id="form-evento">
            <h2>Datos de la posada</h2>
            <label class="campo"><span>Nombre del evento</span><input class="entrada" name="titulo" maxlength="60" value="${esc(e.titulo)}"></label>
            <div class="rejilla-2">
              <label class="campo"><span>Fecha</span><input class="entrada" type="date" name="fecha" value="${esc(e.fecha)}"></label>
              <label class="campo"><span>Hora</span><input class="entrada" type="time" name="hora" value="${esc(e.hora)}"></label>
            </div>
            <label class="campo"><span>Lugar</span><input class="entrada" name="lugar" maxlength="100" value="${esc(e.lugar)}" placeholder="Ej. Terraza del comedor"></label>
            <label class="campo"><span>Dirección</span><input class="entrada" name="direccion" maxlength="200" value="${esc(e.direccion)}" placeholder="Calle, número, colonia, ciudad"></label>
            <label class="campo"><span>Enlace de mapa (opcional)</span><small>Si lo dejas vacío, se busca la dirección en Google Maps.</small><input class="entrada" name="mapa" maxlength="500" value="${esc(e.mapa)}" placeholder="https://maps.app.goo.gl/…"></label>
            <label class="campo"><span>Texto de la invitación</span><textarea class="entrada" name="invitacion" maxlength="600">${esc(e.invitacion)}</textarea></label>
            <label class="campo"><span>Intercambio de tazas</span><small>Apagado, no se ve en la página: ni el enlace, ni el contador, ni las preguntas al apuntarse.</small>
              <select class="entrada" name="tazas"><option value="0" ${conTazas() ? '' : 'selected'}>Apagado</option><option value="1" ${conTazas() ? 'selected' : ''}>Prendido</option></select></label>
            <div class="rejilla-2">
              <label class="campo"><span>Presupuesto de taza ($)</span><input class="entrada" name="presupuesto" inputmode="numeric" maxlength="10" value="${esc(e.presupuesto)}"></label>
              <label class="campo"><span>Límite para entrar a las tazas</span><input class="entrada" type="date" name="limite_tazas" value="${esc(e.limite_tazas)}"></label>
            </div>
            <label class="campo"><span>Fecha límite para apuntarse</span><input class="entrada" type="date" name="limite" value="${esc(e.limite)}"></label>
            <label class="campo"><span>Reglas del intercambio</span><small>Una por renglón.</small><textarea class="entrada" name="reglas" maxlength="800">${esc(e.reglas)}</textarea></label>
            <button class="boton" type="submit">${ic('check')} Guardar datos</button>
          </form>

          <form class="tarjeta" id="form-cats">
            <h2>¿Qué se puede llevar?</h2>
            <p class="suave chico">Categorías de comida y cuántas personas caben en cada una (0 = sin límite). Si borras una, quienes la tenían quedan en «Aún no sé».</p>
            <div id="cats" style="display:grid;gap:8px"></div>
            <button class="boton mini claro" type="button" id="cat-mas">${ic('mas')} Agregar categoría</button>
            <button class="boton" type="submit">${ic('check')} Guardar categorías</button>
          </form>
        </div>

        <p class="pie"><a href="#inicio" id="salir-admin">Salir de organización</a></p>
      </div>`;

    // sorteo
    const sortear = $('#sortear');
    if (sortear && !sortear.disabled) dobleToque(sortear, async () => {
      try { const r = await api('admin_sorteo', {}, true); avisar(`Sorteo listo con ${r.participantes} personas. Ya pueden girar su ruleta.`); vistaAdmin(); } catch (err) { avisar(err.message, true); }
    });
    const deshacer = $('#deshacer');
    if (deshacer) dobleToque(deshacer, async () => {
      try { await api('admin_deshacer_sorteo', {}, true); avisar('Sorteo deshecho.'); vistaAdmin(); } catch (err) { avisar(err.message, true); }
    });
    $('#ver-asig')?.addEventListener('click', (ev2) => {
      verAsignaciones = !verAsignaciones;
      $$('.col-asig').forEach((c) => { c.hidden = !verAsignaciones; });
      ev2.currentTarget.textContent = verAsignaciones ? 'Ocultar asignaciones' : 'Mostrar a quién le regala cada quien';
    });
    $$('[data-borrar]').forEach((b) => dobleToque(b, async () => {
      try { await api('admin_borrar', { id: Number(b.dataset.borrar) }, true); avisar('Persona eliminada.'); vistaAdmin(); } catch (err) { avisar(err.message, true); }
    }));

    // evento
    $('#form-evento').addEventListener('submit', async (ev2) => {
      ev2.preventDefault();
      const datosEv = Object.fromEntries(new FormData(ev2.currentTarget));
      try { await api('admin_evento', datosEv, true); await recargar(); avisar('Datos guardados.'); } catch (err) { avisar(err.message, true); }
    });

    // categorías
    const cats = estado.categorias.map((c) => ({ id: c.id, nombre: c.nombre, cupo: c.cupo }));
    const pintarCats = () => {
      $('#cats').innerHTML = cats.map((c, i) => `
        <div class="cat-edit">
          <input class="entrada" data-i="${i}" data-campo="nombre" value="${esc(c.nombre)}" maxlength="40" aria-label="Nombre de la categoría">
          <input class="entrada" data-i="${i}" data-campo="cupo" type="number" min="0" max="99" value="${c.cupo}" aria-label="Cupo">
          <button type="button" class="boton mini peligro" data-quitar="${i}" aria-label="Quitar">${ic('borrar')}</button>
        </div>`).join('');
      $$('#cats input').forEach((el) => el.addEventListener('input', () => { cats[el.dataset.i][el.dataset.campo] = el.dataset.campo === 'cupo' ? Number(el.value) : el.value; }));
      $$('[data-quitar]').forEach((b) => b.addEventListener('click', () => { cats.splice(Number(b.dataset.quitar), 1); pintarCats(); }));
    };
    pintarCats();
    $('#cat-mas').addEventListener('click', () => { cats.push({ id: null, nombre: '', cupo: 0 }); pintarCats(); $$('#cats input[data-campo=nombre]').at(-1).focus(); });
    $('#form-cats').addEventListener('submit', async (ev2) => {
      ev2.preventDefault();
      try { await api('admin_categorias', { categorias: cats }, true); await recargar(); avisar('Categorías guardadas.'); vistaAdmin(); } catch (err) { avisar(err.message, true); }
    });

    $('#salir-admin').addEventListener('click', () => { pinAdmin = ''; try { sessionStorage.removeItem('navidena-pin'); } catch {} });
  }

  function vistaAdminPin(error = '') {
    main.innerHTML = `
      <div class="contenido angosto">
        <form class="tarjeta" id="form-pin">
          <div class="fila">${ic('candado').replace('<svg', '<svg style="width:32px;height:32px;color:var(--rojo)"')}<h2>Solo para quien organiza</h2></div>
          <label class="campo"><span>PIN de organización</span><input class="entrada" type="password" name="pin" inputmode="numeric" autocomplete="current-password" required></label>
          <p class="error-txt">${esc(error)}</p>
          <button class="boton" type="submit">Entrar</button>
        </form>
      </div>`;
    $('#form-pin').addEventListener('submit', (e) => {
      e.preventDefault();
      pinAdmin = new FormData(e.currentTarget).get('pin').trim();
      try { sessionStorage.setItem('navidena-pin', pinAdmin); } catch {}
      vistaAdmin();
    });
    $('[name=pin]').focus();
  }

  /* ---------- Arranque ---------- */
  window.addEventListener('hashchange', ir);
  recargar().then(ir).catch((err) => {
    main.innerHTML = `<div class="contenido angosto"><div class="nota alerta">${ic('reloj')}<span>${esc(err.message)}</span></div>
      <button class="boton" onclick="location.reload()">Intentar de nuevo</button></div>`;
  });
  setInterval(() => { if (estado.evento.fecha) pintarDock(); }, 10000);
})();

// Lectura de los temas en voz alta, con las voces del propio dispositivo.
// Temas con botón «Escuchar»: por ahora, solo el de prueba.
const readerTopics = ['component-bloque-1-tema-01'];

const readerRateKey = 'temario-velocidad-voz';
const readerRates = [0.75, 1, 1.25, 1.5, 1.75, 2];
const readerMaxChunk = 180; // algunas voces se cortan con textos largos

const reader = {
    component: null,
    items: [],      // { element, chunks, isHeading }
    index: 0,
    chunk: 0,
    playing: false,
    session: 0,     // descarta los avisos de voces ya canceladas
    rate: 1,
    silentChunks: 0, // frases seguidas que terminan sin sonar
    wakeLock: null,
    bar: null
};

/* ---------- Del HTML al texto que se lee ---------- */

const readerRomans = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
const readerFractions = { '1/10': 'un décimo', '1/5': 'un quinto', '1/4': 'un cuarto', '1/3': 'un tercio', '2/3': 'dos tercios', '3/5': 'tres quintos' };

function toSpokenText(text)
{
    return text
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\bart\.\s*/gi, 'artículo ')
        .replace(/\barts\.\s*/gi, 'artículos ')
        .replace(/\bArt: (?=\d)/g, 'Artículo ')
        .replace(/\bArtículos: (?=\d+\.?$)/g, 'Artículo ')
        .replace(/\bArtículos: (?=\d)/g, 'Artículos ')
        .replace(/\b(\d{1,4})\/((?:19|20)\d{2})\b/g, '$1 de $2')
        .replace(/\bTC\b/g, 'Tribunal Constitucional')
        .replace(/\(CE\)/g, '')
        .replace(/\bCE\b/g, 'Constitución')
        .replace(/\b(1\/10|1\/5|1\/4|1\/3|2\/3|3\/5)(?!\d)/g, value => readerFractions[value])
        .replace(/\b1\.ª/g, 'primera')
        .replace(/\b2\.ª/g, 'segunda')
        .replace(/\b(Título|Capítulo|Bloque)(:?) ([IVX]+)\b/g, (match, word, colon, roman) => `${word} ${readerRomans[roman] ?? roman}`)
        .replace(/\b(\d{1,2})\.(\d{1,2})(?!\d)/g, '$1 punto $2')
        .replace(/\b([a-z])\)/g, '$1')
        .replace(/[«»"]/g, '')
        .replace(/\s*[()·]\s*/g, ', ')
        .replace(/(,\s*)+([,.;:])/g, '$2')
        .replace(/\s+([,.;:])/g, '$1')
        .replace(/ {2,}/g, ' ')
        .replace(/^[,\s]+|[,\s]+$/g, '');
}

// Parte el texto por frases y, si aún es largo, por comas o espacios
function splitSpokenText(text)
{
    const chunks = [];

    for(const sentence of text.match(/.+?(?:[.;:?!]+(?=\s|$)|$)/g) ?? [])
    {
        let rest = sentence.trim();

        while(rest.length > readerMaxChunk)
        {
            const slice = rest.slice(0, readerMaxChunk);
            const comma = slice.lastIndexOf(', ');
            const cut = comma > 60 ? comma + 1 : slice.lastIndexOf(' ');

            chunks.push(rest.slice(0, cut).trim());
            rest = rest.slice(cut).trim();
        }

        const last = chunks.length - 1;

        if(rest === '') continue;

        // Las frases cortas se juntan para que no haya tantas pausas
        if(last >= 0 && chunks[last].length + rest.length < readerMaxChunk) chunks[last] += ' ' + rest;
        else chunks.push(rest);
    }

    return chunks;
}

function endSentence(text)
{
    return /[.:;?!]$/.test(text) ? text : text + '.';
}

function getRowText(row)
{
    const headers = [...row.closest('table').querySelectorAll('thead th')].map(th => th.textContent.trim());

    return [...row.cells]
        .map((cell, index) =>
        {
            const value = cell.textContent.trim();

            if(value === '') return '';

            return endSentence(headers[index] ? `${headers[index].replace(/\.$/, '')}: ${value}` : value);
        })
        .join(' ');
}

function collectReaderItems(component)
{
    const items = [];

    for(const element of component.querySelectorAll('h1, h2, h3, h4, p, li, .alert, tbody tr'))
    {
        if(element.matches('h2') && element.textContent.trim() === 'Fuentes') break;
        if(element.parentElement.closest('li, .alert, td')) continue; // ya se lee con su contenedor

        const source = element.matches('tr') ? getRowText(element) : element.textContent;
        const chunks = splitSpokenText(endSentence(toSpokenText(source)));

        if(chunks.length > 0) items.push({ element, chunks, isHeading: element.matches('h1, h2, h3, h4') });
    }

    return items;
}

/* ---------- Voz ---------- */

function getSpanishVoice()
{
    const voices = speechSynthesis.getVoices().filter(voice => /^es([-_]|$)/i.test(voice.lang));
    const score = voice => (/^es[-_]es/i.test(voice.lang) ? 2 : 0) + (voice.localService ? 1 : 0);

    return voices.sort((a, b) => score(b) - score(a))[0] ?? null;
}

function speakCurrentChunk()
{
    const item = reader.items[reader.index];

    if(item === undefined) return stopReader();

    const voices = speechSynthesis.getVoices();
    const voice = getSpanishVoice();

    if(voices.length > 0 && voice === null)
    {
        pauseReader();
        return setReaderStatus('Este dispositivo no tiene ninguna voz en español. Instálala en sus ajustes de texto a voz.');
    }

    const session = ++reader.session;
    const utterance = new SpeechSynthesisUtterance(item.chunks[reader.chunk]);

    utterance.lang = voice?.lang.replace('_', '-') ?? 'es-ES';
    utterance.rate = reader.rate;
    if(voice) utterance.voice = voice;

    const startedAt = performance.now();

    utterance.onend = () =>
    {
        if(session !== reader.session || !reader.playing) return;

        // Hay navegadores que aceptan el texto, pero no tienen con qué leerlo
        reader.silentChunks = performance.now() - startedAt < 60 ? reader.silentChunks + 1 : 0;

        if(reader.silentChunks >= 3)
        {
            goToReaderItem(0, false);
            pauseReader();
            return setReaderStatus('Este navegador no reproduce voz. Prueba con Chrome, Edge o Safari.');
        }

        if(reader.chunk + 1 < item.chunks.length)
        {
            reader.chunk++;
        }
        else
        {
            reader.index++;
            reader.chunk = 0;
            markCurrentItem();
        }

        speakCurrentChunk();
    };

    utterance.onerror = event =>
    {
        if(session !== reader.session || !reader.playing) return;

        pauseReader();

        if(!['interrupted', 'canceled'].includes(event.error))
        {
            setReaderStatus('No se ha podido usar la voz del dispositivo. Vuelve a pulsar reproducir.');
        }
    };

    reader.utterance = utterance; // sin esta referencia, algunos navegadores pierden el aviso de fin
    speechSynthesis.speak(utterance);
}

/* ---------- Reproducción ---------- */

function playReader()
{
    if(reader.items.length === 0) return;

    reader.playing = true;
    reader.silentChunks = 0;
    reader.session++;
    speechSynthesis.cancel();
    showReaderBar();
    markCurrentItem();
    updateReaderBar();
    keepScreenOn();
    speakCurrentChunk();
}

// En Android no funciona la pausa del navegador: se corta y se repite la frase al seguir
function pauseReader()
{
    reader.playing = false;
    reader.session++;
    speechSynthesis.cancel();
    releaseScreen();
    updateReaderBar();
}

function stopReader()
{
    pauseReader();
    reader.index = 0;
    reader.chunk = 0;
    document.querySelectorAll('.reader-current').forEach(element => element.classList.remove('reader-current'));
    document.body.classList.remove('reader-open');
    if(reader.bar) reader.bar.hidden = true;
}

function goToReaderItem(index, keepPlaying = reader.playing)
{
    reader.index = index;
    reader.chunk = 0;

    if(keepPlaying) playReader();
    else markCurrentItem();
}

function goToNextSection()
{
    const next = reader.items.findIndex((item, index) => index > reader.index && item.isHeading);

    if(next !== -1) goToReaderItem(next);
}

// Vuelve al principio del apartado y, si ya está ahí, al anterior
function goToPreviousSection()
{
    const headings = reader.items.map((item, index) => item.isHeading ? index : -1).filter(index => index !== -1);
    const current = headings.filter(index => index <= reader.index).pop() ?? 0;
    const target = reader.index > current ? current : headings.filter(index => index < current).pop() ?? 0;

    goToReaderItem(target);
}

function changeReaderRate()
{
    reader.rate = readerRates[(readerRates.indexOf(reader.rate) + 1) % readerRates.length];

    try { localStorage.setItem(readerRateKey, reader.rate); }
    catch (error) { /* sin almacenamiento, la velocidad dura hasta recargar */ }

    if(reader.playing) playReader();
    else updateReaderBar();
}

async function keepScreenOn()
{
    if(!('wakeLock' in navigator) || reader.wakeLock) return;

    try
    {
        const lock = await navigator.wakeLock.request('screen');

        if(!reader.playing || reader.wakeLock) return lock.release();

        reader.wakeLock = lock;
        lock.addEventListener('release', () => { if(reader.wakeLock === lock) reader.wakeLock = null; });
    }
    catch (error) { /* con poca batería el móvil puede negarse */ }
}

function releaseScreen()
{
    reader.wakeLock?.release();
    reader.wakeLock = null;
}

/* ---------- Interfaz ---------- */

function createReaderButton(icon, label, action, text = '')
{
    const button = document.createElement('button');

    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.innerHTML = icon ? `<i class="bi ${icon}" aria-hidden="true"></i>` : '';
    button.append(text);
    button.addEventListener('click', action);

    return button;
}

function showReaderBar()
{
    if(!reader.bar)
    {
        const bar = document.createElement('section');
        const status = document.createElement('p');
        const controls = document.createElement('div');

        bar.id = 'reader-bar';
        bar.setAttribute('aria-label', 'Lectura en voz alta');
        status.className = 'reader-status';
        controls.className = 'reader-controls';

        reader.playButton = createReaderButton('bi-pause-fill', 'Pausar', () => reader.playing ? pauseReader() : playReader());
        reader.playButton.className = 'reader-play';
        reader.rateButton = createReaderButton('', 'Cambiar la velocidad', changeReaderRate);

        controls.append(
            reader.rateButton,
            createReaderButton('bi-skip-start-fill', 'Apartado anterior', goToPreviousSection),
            reader.playButton,
            createReaderButton('bi-skip-end-fill', 'Apartado siguiente', goToNextSection),
            createReaderButton('bi-x-lg', 'Cerrar la lectura', stopReader)
        );

        bar.append(status, controls);
        document.body.append(bar);
        reader.bar = bar;
        reader.status = status;
    }

    reader.bar.hidden = false;
    document.body.classList.add('reader-open');
}

function setReaderStatus(text)
{
    if(reader.status) reader.status.textContent = text;
}

function updateReaderBar()
{
    if(!reader.bar) return;

    const label = reader.playing ? 'Pausar' : 'Reproducir';
    const rate = String(reader.rate).replace('.', ',');

    reader.playButton.innerHTML = `<i class="bi ${reader.playing ? 'bi-pause-fill' : 'bi-play-fill'}" aria-hidden="true"></i>`;
    reader.playButton.setAttribute('aria-label', label);
    reader.playButton.title = label;
    reader.rateButton.textContent = `${rate}×`;
    reader.rateButton.setAttribute('aria-label', `Velocidad ${rate}. Pulsa para cambiarla`);
}

function markCurrentItem()
{
    const item = reader.items[reader.index];

    document.querySelectorAll('.reader-current').forEach(element => element.classList.remove('reader-current'));

    if(item === undefined) return;

    const heading = reader.items.slice(0, reader.index + 1).filter(({ isHeading }) => isHeading).pop();
    const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    item.element.classList.add('reader-current');
    item.element.scrollIntoView({ block: 'center', behavior: isCalm ? 'auto' : 'smooth' });
    setReaderStatus(heading?.element.dataset.readerTitle ?? '');
}

function addReaderTo(component)
{
    reader.component = component;
    reader.items = collectReaderItems(component);
    reader.index = 0;
    reader.chunk = 0;

    reader.items.forEach(({ element, isHeading }, index) =>
    {
        if(!isHeading) return;

        element.dataset.readerTitle = element.textContent.trim();

        if(element.matches('h1')) return;

        const button = createReaderButton('bi-volume-up', `Escuchar desde «${element.dataset.readerTitle}»`, () =>
        {
            reader.index = index;
            reader.chunk = 0;
            playReader();
        });

        button.className = 'reader-from-here';
        element.append(button);
    });

    const button = createReaderButton('bi-volume-up-fill', 'Escuchar este tema', () =>
    {
        reader.index = 0;
        reader.chunk = 0;
        playReader();
    }, ' Escuchar');

    button.className = 'btn reader-start';
    component.querySelector('h1').after(button);
}

function watchReaderTopic()
{
    const component = document.querySelector('#content')?.firstElementChild ?? null;

    if(component === reader.component) return;

    if(reader.component)
    {
        stopReader();
        reader.component = null;
        reader.items = [];
    }

    // El HTML del tema llega después que su etiqueta
    if(component && readerTopics.includes(component.localName) && component.querySelector('h1')) addReaderTo(component);
}

if('speechSynthesis' in window)
{
    try { reader.rate = readerRates.find(rate => rate === Number(localStorage.getItem(readerRateKey))) ?? 1; }
    catch (error) { /* se queda la velocidad normal */ }

    speechSynthesis.getVoices(); // en algunos navegadores la lista llega más tarde

    new MutationObserver(watchReaderTopic).observe(document.querySelector('#content'), { childList: true, subtree: true });

    window.addEventListener('pagehide', () => speechSynthesis.cancel());

    // Al volver a la página, sigue si el móvil cortó la voz
    document.addEventListener('visibilitychange', () =>
    {
        if(document.visibilityState !== 'visible' || !reader.playing) return;

        if(speechSynthesis.speaking && !speechSynthesis.paused) keepScreenOn();
        else playReader();
    });
}

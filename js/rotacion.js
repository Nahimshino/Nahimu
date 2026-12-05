/*
 * Rotación automática de imágenes con transición de deslizamiento.
 * Galería y Work: cada 4 s. En la galería nunca se deslizan más de 2 tarjetas a la vez.
 *
 * Galería (index): cada tarjeta cambia de imagen por su cuenta, con un desfase
 *   aleatorio para que no cambien todas a la vez. El efecto hover se mantiene
 *   porque solo se cambia la capa de imagen de la cara frontal.
 * Work (proyectos): en cada proyecto la portada y las dos imágenes de detalle
 *   avanzan juntas, y todas las fichas cambian al mismo tiempo. El texto
 *   alternativo, el título y el pie de foto cambian con cada imagen.
 *
 * Se desactiva con "reducir movimiento" y solo anima lo que está en pantalla.
 */
(() => {
    const GALLERY_INTERVAL = 4000; // cada tarjeta de la galería
    const MAX_SIMULTANEOUS = 2;    // tarjetas deslizándose a la vez como máximo
    const WORK_INTERVAL = 4000;    // work
    const SLIDE = 850;          // duración del deslizamiento (ms)

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }

    const visible = new WeakSet();
    const observer = 'IntersectionObserver' in window
        ? new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    visible.add(entry.target);
                } else {
                    visible.delete(entry.target);
                }
            });
        }, { rootMargin: '200px 0px' })
        : null;

    const watch = (element) => {
        if (observer) {
            observer.observe(element);
        } else {
            visible.add(element);
        }
    };

    const canAnimate = (element) => !document.hidden && !document.body.classList.contains('visor-open') && visible.has(element);

    const preload = (src, srcset, sizes) => new Promise((resolve) => {
        const image = new Image();

        if (sizes) {
            image.sizes = sizes;
        }

        if (srcset) {
            image.srcset = srcset;
        }

        image.src = src;

        const done = () => resolve();
        if (image.decode) {
            image.decode().then(done, done);
        } else {
            image.onload = done;
            image.onerror = done;
        }
    });

    /* ---------- Galería ---------- */
    let activeSlides = 0;
    const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

    const setupGalleryCard = (card) => {
        const face = card.querySelector('.gallery-card__face--front');
        const slides = (face?.dataset.slides || '').split('|').filter(Boolean);

        if (!face || slides.length < 2) {
            return null;
        }

        const layer = document.createElement('span');
        layer.className = 'gallery-card__slide';
        layer.setAttribute('aria-hidden', 'true');
        face.appendChild(layer);

        let index = 0;
        let busy = false;

        const next = async () => {
            if (busy || !canAnimate(card)) {
                return;
            }

            busy = true;
            const nextIndex = (index + 1) % slides.length;
            await preload(slides[nextIndex]);

            // Nunca más de MAX_SIMULTANEOUS tarjetas deslizándose al mismo tiempo.
            while (activeSlides >= MAX_SIMULTANEOUS) {
                await wait(80);
            }

            activeSlides += 1;

            // La nueva imagen entra deslizándose desde la derecha sobre la actual.
            layer.classList.remove('is-sliding');
            layer.style.backgroundImage = `url('${slides[nextIndex]}')`;
            void layer.offsetWidth;
            layer.classList.add('is-sliding');

            window.setTimeout(() => {
                face.style.setProperty('--card-image', `url('${slides[nextIndex]}')`);
                layer.classList.remove('is-sliding');
                index = nextIndex;
                busy = false;
                activeSlides -= 1;
            }, SLIDE + 40);
        };

        watch(card);
        return next;
    };

    const galleryCards = [...document.querySelectorAll('.gallery-card')]
        .map(setupGalleryCard)
        .filter(Boolean);

    if (galleryCards.length > 0) {
        // Orden desordenado y fijo; cada tarjeta cambia cada GALLERY_INTERVAL y las
        // tarjetas se reparten a lo largo de ese tiempo para que no coincidan.
        for (let i = galleryCards.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [galleryCards[i], galleryCards[j]] = [galleryCards[j], galleryCards[i]];
        }

        const step = GALLERY_INTERVAL / galleryCards.length;
        let turn = 0;

        window.setTimeout(() => {
            window.setInterval(() => {
                galleryCards[turn % galleryCards.length]();
                turn += 1;
            }, step);
        }, 1500);
    }

    /* ---------- Work ---------- */
    const readFigure = (figure) => {
        const image = figure.querySelector('img');
        const caption = figure.querySelector('figcaption');

        return {
            src: image.getAttribute('src'),
            srcset: image.getAttribute('srcset') || '',
            full: image.dataset.full || '',
            alt: image.getAttribute('alt') || '',
            title: image.getAttribute('title') || '',
            caption: caption ? caption.innerHTML : '',
        };
    };

    const pieces = [];

    document.querySelectorAll('.work-piece').forEach((piece) => {
        const figures = [...piece.querySelectorAll(':scope .work-piece__media, :scope .work-piece__figure')]
            .filter((figure) => !figure.closest('template') && figure.querySelector('img'));
        const extra = piece.querySelector('template.work-piece__extra');
        const extraFigures = extra ? [...extra.content.querySelectorAll('figure')] : [];
        const pool = [...figures, ...extraFigures].map(readFigure);

        if (figures.length === 0 || pool.length <= 1) {
            return;
        }

        // Mantener el tamaño de cada hueco aunque cambie la proporción de la imagen.
        figures.forEach((figure) => {
            const image = figure.querySelector('img');
            const width = image.getAttribute('width');
            const height = image.getAttribute('height');

            if (width && height) {
                image.style.aspectRatio = `${width} / ${height}`;
            }
        });

        watch(piece);
        pieces.push({ piece, figures, pool, offset: 0 });
    });

    const pickSource = (figure, item) => {
        // Elegir la versión adecuada al tamaño en pantalla (800 px o completa).
        const needed = figure.querySelector('img').getBoundingClientRect().width * (window.devicePixelRatio || 1);
        const small = item.srcset.split(',').map((part) => part.trim().split(/\s+/)).find(([, w]) => w === '800w');
        return small && needed <= 800 ? small[0] : item.src;
    };

    const applyItem = (figure, item) => {
        const image = figure.querySelector('img');
        const caption = figure.querySelector('figcaption');
        let slide = figure.querySelector('.work-piece__slide');

        if (!slide) {
            slide = document.createElement('div');
            slide.className = 'work-piece__slide';
            slide.setAttribute('aria-hidden', 'true');
            figure.appendChild(slide);
        }

        // Capa que se desliza sobre la imagen actual, con el mismo tamaño y posición.
        slide.classList.remove('is-sliding');
        slide.style.top = `${image.offsetTop}px`;
        slide.style.left = `${image.offsetLeft}px`;
        slide.style.width = `${image.offsetWidth}px`;
        slide.style.height = `${image.offsetHeight}px`;
        slide.style.backgroundImage = `url('${pickSource(figure, item)}')`;
        void slide.offsetWidth;
        slide.classList.add('is-sliding');
        caption?.classList.add('is-fading');

        window.setTimeout(async () => {
            image.removeAttribute('srcset');
            image.src = item.src;
            if (item.srcset) {
                image.srcset = item.srcset;
            }
            image.alt = item.alt;
            image.title = item.title;
            image.dataset.full = item.full || item.src;
            if (image.hasAttribute('aria-label')) {
                image.setAttribute('aria-label', `${item.alt} – ver en alta resolución`);
            }
            if (caption) {
                caption.innerHTML = item.caption;
                caption.classList.remove('is-fading');
            }

            try {
                await image.decode();
            } catch {
                // Si no se puede decodificar, se quita la capa igualmente.
            }

            slide.classList.remove('is-sliding');
        }, SLIDE + 40);
    };

    const tickWork = async () => {
        const active = pieces.filter((entry) => canAnimate(entry.piece));

        if (active.length === 0) {
            return;
        }

        // Precargar todo lo que va a entrar y luego cambiar todas a la vez.
        await Promise.all(active.flatMap((entry) => entry.figures.map((figure, slot) => {
            const item = entry.pool[(entry.offset + 1 + slot) % entry.pool.length];
            const image = figure.querySelector('img');
            return preload(item.src, item.srcset, image.getAttribute('sizes'));
        })));

        active.forEach((entry) => {
            entry.offset = (entry.offset + 1) % entry.pool.length;
            entry.figures.forEach((figure, slot) => {
                applyItem(figure, entry.pool[(entry.offset + slot) % entry.pool.length]);
            });
        });
    };

    if (pieces.length > 0) {
        let running = false;
        window.setInterval(async () => {
            if (running) {
                return;
            }

            running = true;
            try {
                await tickWork();
            } finally {
                running = false;
            }
        }, WORK_INTERVAL);
    }
})();

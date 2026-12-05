/*
 * Rotación automática de imágenes (cada 1,5 s).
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
    const INTERVAL = 1500;
    const FADE = 450;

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
    const setupGalleryCard = (card) => {
        const face = card.querySelector('.gallery-card__face--front');
        const slides = (face?.dataset.slides || '').split('|').filter(Boolean);

        if (!face || slides.length < 2) {
            return;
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

            layer.style.backgroundImage = `url('${slides[nextIndex]}')`;
            layer.classList.add('is-visible');

            window.setTimeout(() => {
                face.style.setProperty('--card-image', `url('${slides[nextIndex]}')`);
                layer.classList.remove('is-visible');
                index = nextIndex;
                busy = false;
            }, FADE + 30);
        };

        watch(card);

        // Desfase aleatorio: cada tarjeta empieza en un momento distinto.
        const offset = Math.round(Math.random() * INTERVAL * 1.6);
        window.setTimeout(() => {
            next();
            window.setInterval(next, INTERVAL + Math.round(Math.random() * 400));
        }, INTERVAL + offset);
    };

    document.querySelectorAll('.gallery-card').forEach(setupGalleryCard);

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

    const applyItem = (figure, item) => {
        const image = figure.querySelector('img');
        const caption = figure.querySelector('figcaption');

        image.classList.add('is-fading');

        window.setTimeout(() => {
            image.removeAttribute('srcset');
            image.src = item.src;
            if (item.srcset) {
                image.srcset = item.srcset;
            }
            image.alt = item.alt;
            image.title = item.title;
            if (item.full) {
                image.dataset.full = item.full;
            }
            if (image.hasAttribute('aria-label')) {
                image.setAttribute('aria-label', `${item.alt} – ver en alta resolución`);
            }
            if (caption) {
                caption.innerHTML = item.caption;
            }
            image.classList.remove('is-fading');
        }, FADE / 2);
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
        }, INTERVAL);
    }
})();

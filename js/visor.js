/*
 * Visor de imágenes de Work: al hacer clic en una imagen se abre a pantalla
 * completa en su máxima resolución (data-full), con su pie de foto y flechas
 * para recorrer las imágenes del mismo proyecto.
 */
(() => {
    const pieces = [...document.querySelectorAll('.work-piece')];

    if (pieces.length === 0 || typeof HTMLDialogElement === 'undefined') {
        return;
    }

    const readItem = (image, caption) => ({
        src: image.getAttribute('src'),
        full: image.dataset.full || image.getAttribute('src'),
        alt: image.getAttribute('alt') || '',
        caption: caption ? caption.innerHTML : '',
    });

    const poolFor = (piece) => {
        const items = [];
        const add = (figure) => {
            const image = figure.querySelector('img');
            if (!image) {
                return;
            }
            const item = readItem(image, figure.querySelector('figcaption'));
            if (!items.some((existing) => existing.src === item.src)) {
                items.push(item);
            }
        };

        piece.querySelectorAll('.work-piece__media, .work-piece__figure').forEach((figure) => {
            if (!figure.closest('template')) {
                add(figure);
            }
        });

        const extra = piece.querySelector('template.work-piece__extra');
        extra?.content.querySelectorAll('figure').forEach(add);
        return items;
    };

    // Guardar el conjunto inicial antes de que la rotación cambie las imágenes.
    const pools = new Map(pieces.map((piece) => [piece, poolFor(piece)]));

    const dialog = document.createElement('dialog');
    dialog.className = 'visor';
    dialog.setAttribute('aria-label', 'Imagen en alta resolución / Full resolution image');
    dialog.innerHTML = `
        <button class="visor__close" type="button" aria-label="Cerrar / Close">&times;</button>
        <button class="visor__nav visor__nav--prev" type="button" aria-label="Imagen anterior / Previous image">&#8249;</button>
        <figure class="visor__figure">
            <img class="visor__image" alt="" />
            <figcaption class="visor__caption"></figcaption>
        </figure>
        <button class="visor__nav visor__nav--next" type="button" aria-label="Imagen siguiente / Next image">&#8250;</button>
        <p class="visor__counter" aria-live="polite"></p>
    `;
    document.body.appendChild(dialog);

    const dialogImage = dialog.querySelector('.visor__image');
    const dialogCaption = dialog.querySelector('.visor__caption');
    const counter = dialog.querySelector('.visor__counter');
    const prevButton = dialog.querySelector('.visor__nav--prev');
    const nextButton = dialog.querySelector('.visor__nav--next');

    let pool = [];
    let index = 0;
    let lastTrigger = null;

    const show = (newIndex) => {
        index = (newIndex + pool.length) % pool.length;
        const item = pool[index];

        // Primero la versión ya cargada y luego la de máxima resolución.
        dialogImage.src = item.src;
        dialogImage.alt = item.alt;
        dialogCaption.innerHTML = item.caption;
        counter.textContent = `${index + 1} / ${pool.length}`;

        if (item.full && item.full !== item.src) {
            const fullImage = new Image();
            fullImage.onload = () => {
                if (pool[index] === item) {
                    dialogImage.src = item.full;
                }
            };
            fullImage.src = item.full;
        }

        const single = pool.length < 2;
        prevButton.hidden = single;
        nextButton.hidden = single;
        counter.hidden = single;
    };

    const open = (image) => {
        const piece = image.closest('.work-piece');
        pool = pools.get(piece) || [];

        if (pool.length === 0) {
            return;
        }

        const current = pool.findIndex((item) => item.src === image.getAttribute('src'));
        lastTrigger = image;
        show(current >= 0 ? current : 0);
        document.body.classList.add('visor-open');
        dialog.showModal();
    };

    const close = () => {
        if (dialog.open) {
            dialog.close();
        }
    };

    dialog.addEventListener('close', () => {
        document.body.classList.remove('visor-open');
        dialogImage.removeAttribute('src');
        lastTrigger?.focus();
    });

    dialog.querySelector('.visor__close').addEventListener('click', close);
    prevButton.addEventListener('click', () => show(index - 1));
    nextButton.addEventListener('click', () => show(index + 1));

    // Clic fuera de la imagen cierra el visor.
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) {
            close();
        }
    });

    dialog.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') {
            show(index - 1);
        } else if (event.key === 'ArrowRight') {
            show(index + 1);
        }
    });

    pieces.forEach((piece) => {
        piece.querySelectorAll('.work-piece__hero-image, .work-piece__gallery img').forEach((image) => {
            image.classList.add('is-zoomable');
            image.setAttribute('tabindex', '0');
            image.setAttribute('role', 'button');
            image.setAttribute('aria-haspopup', 'dialog');
            image.setAttribute('aria-label', `${image.getAttribute('alt') || ''} – ver en alta resolución`);
            image.addEventListener('click', () => open(image));
            image.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    open(image);
                }
            });
        });
    });
})();

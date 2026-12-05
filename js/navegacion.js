/*
 * Navegación entre secciones sin "#" en la URL.
 *
 * - Los enlaces con data-seccion="id" llevan a la página de su href y bajan a la
 *   sección indicada. Si ya estás en esa página, solo hace scroll.
 * - Al cambiar de página, la sección se guarda en sessionStorage y se aplica al cargar.
 * - Los enlaces antiguos con #id siguen funcionando: se hace scroll y se limpia la URL.
 */
(() => {
    const STORAGE_KEY = 'nahimu:seccion';

    const normalizePath = (path) => path.replace(/(index)?(\.html)?$/, '');

    const headerOffset = () => {
        const header = document.getElementById('siteHeader');
        return (header?.getBoundingClientRect().height || 0) + 12;
    };

    const scrollToSection = (id, smooth) => {
        if (id === 'hero' || id === 'top') {
            window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
            return true;
        }

        const target = document.getElementById(id);

        if (!target) {
            return false;
        }

        const top = window.scrollY + target.getBoundingClientRect().top - headerOffset();
        window.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
        return true;
    };

    const goTo = (href, sectionId) => {
        const url = new URL(href, window.location.href);

        if (normalizePath(url.pathname) === normalizePath(window.location.pathname)) {
            scrollToSection(sectionId, true);
            return;
        }

        try {
            sessionStorage.setItem(STORAGE_KEY, sectionId);
            window.location.href = url.pathname + url.search;
        } catch {
            // Sin sessionStorage: se pasa la sección en el hash y se limpia al cargar.
            window.location.href = `${url.pathname}${url.search}#${encodeURIComponent(sectionId)}`;
        }
    };

    window.nahimuIrA = goTo;

    // Evitar arrastrar imágenes y copiar contenido fuera del formulario.
    const isEditable = (node) => node instanceof Element && Boolean(node.closest('input, textarea, select, [contenteditable="true"]'));

    document.addEventListener('dragstart', (event) => {
        if (event.target instanceof HTMLImageElement) {
            event.preventDefault();
        }
    });

    document.addEventListener('copy', (event) => {
        if (!isEditable(document.activeElement)) {
            event.preventDefault();
        }
    });

    document.addEventListener('click', (event) => {
        const link = event.target instanceof Element ? event.target.closest('a[data-seccion]') : null;

        if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }

        event.preventDefault();
        goTo(link.href, link.dataset.seccion);
    });

    let pending = null;

    try {
        pending = sessionStorage.getItem(STORAGE_KEY);
        sessionStorage.removeItem(STORAGE_KEY);
    } catch {
        pending = null;
    }

    const legacyHash = window.location.hash ? decodeURIComponent(window.location.hash.slice(1)) : '';

    if (legacyHash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    const target = pending || legacyHash;

    if (!target) {
        return;
    }

    const run = () => scrollToSection(target, false);

    if (document.readyState === 'complete') {
        run();
    } else {
        window.addEventListener('load', () => {
            requestAnimationFrame(run);
            window.setTimeout(run, 50);
        }, { once: true });
    }
})();

import { useEffect } from 'react';

const EDGE = 90;
const MAX_SPEED = 28;

function scrollContainer(element) {
    let node = element instanceof Element ? element : null;

    while (node && node !== document.body && node !== document.documentElement) {
        const { overflowY } = window.getComputedStyle(node);

        if (
            (overflowY === 'auto' || overflowY === 'scroll') &&
            node.scrollHeight > node.clientHeight
        ) {
            return node;
        }

        node = node.parentElement;
    }

    return null;
}

function canScroll(container, direction) {
    if (!container) {
        const root = document.scrollingElement || document.documentElement;
        return direction < 0
            ? root.scrollTop > 0
            : root.scrollTop + window.innerHeight < root.scrollHeight;
    }

    return direction < 0
        ? container.scrollTop > 0
        : container.scrollTop + container.clientHeight < container.scrollHeight;
}

// Browsers do not scroll while an item is dragged, so holding a dragged item
// near the top or bottom edge scrolls the page (or its scroll box) instead.
export function useDragAutoScroll() {
    useEffect(() => {
        let speed = 0;
        let target = null;
        let frame = 0;
        let lastOver = 0;

        const step = () => {
            // dragover fires continuously; silence means the drag left the page.
            if (!speed || performance.now() - lastOver > 250) {
                speed = 0;
                frame = 0;
                return;
            }

            if (target) target.scrollBy(0, speed);
            else window.scrollBy(0, speed);

            frame = window.requestAnimationFrame(step);
        };

        const onDragOver = event => {
            lastOver = performance.now();

            const { clientY } = event;
            const top = Math.min(clientY, window.innerHeight);
            let next = 0;

            if (top < EDGE) {
                next = -Math.ceil(((EDGE - top) / EDGE) * MAX_SPEED);
            } else if (top > window.innerHeight - EDGE) {
                next = Math.ceil(((top - (window.innerHeight - EDGE)) / EDGE) * MAX_SPEED);
            }

            let container = scrollContainer(event.target);

            if (container) {
                const rect = container.getBoundingClientRect();

                if (clientY < rect.top + EDGE) {
                    next = -Math.ceil(((rect.top + EDGE - clientY) / EDGE) * MAX_SPEED);
                } else if (clientY > rect.bottom - EDGE) {
                    next = Math.ceil(((clientY - (rect.bottom - EDGE)) / EDGE) * MAX_SPEED);
                }

                // A scroll box already at its end hands over to the page.
                if (next && !canScroll(container, next)) container = null;
            }

            speed = next && canScroll(container, next) ? next : 0;
            target = container;

            if (speed && !frame) {
                frame = window.requestAnimationFrame(step);
            }
        };

        const stop = () => {
            speed = 0;
        };

        document.addEventListener('dragover', onDragOver);
        document.addEventListener('drop', stop);
        document.addEventListener('dragend', stop);

        return () => {
            document.removeEventListener('dragover', onDragOver);
            document.removeEventListener('drop', stop);
            document.removeEventListener('dragend', stop);
            window.cancelAnimationFrame(frame);
        };
    }, []);
}

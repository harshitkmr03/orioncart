import { useEffect } from 'react';

export const useModalAccessibility = (isOpen, onClose) => {
    useEffect(() => {
        if (!isOpen || typeof document === 'undefined') return undefined;

        const previousActiveElement = document.activeElement;

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose?.();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            if (previousActiveElement && typeof previousActiveElement.focus === 'function') {
                previousActiveElement.focus();
            }
        };
    }, [isOpen, onClose]);
};

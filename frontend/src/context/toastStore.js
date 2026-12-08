import { createContext, useContext } from 'react';

export const ToastContext = createContext(null);

export const useToast = () => {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        return {
            show: () => {},
            success: () => {},
            error: () => {},
            warning: () => {},
            info: () => {},
            confirm: async () => true,
            prompt: async () => null,
        };
    }
    return ctx;
};

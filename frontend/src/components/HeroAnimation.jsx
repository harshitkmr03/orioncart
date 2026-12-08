import React, { useEffect, useRef } from 'react';
import hero2 from '../assets/hero2.svg';

const HeroAnimation = () => {
    const videoRef = useRef(null);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return undefined;

        const prefersReducedMotion = typeof window !== 'undefined'
            && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        if (prefersReducedMotion) return undefined;

        video.muted = true;
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => { /* ignore browser autoplay policy blocks */ });
        }

        return () => {
            try {
                video.pause();
            } catch { /* ignore cleanup errors */ }
        };
    }, []);

    return (
        <div className="absolute inset-0 overflow-hidden bg-slate-900">
            <img
                src={hero2}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover"
            />
            <video
                ref={videoRef}
                src="/video2.mp4"
                className="hero-video relative z-0 h-full w-full object-cover opacity-100"
                poster={hero2}
                loop
                playsInline
                muted
                autoPlay
                preload="auto"
                aria-hidden="true"
            />
        </div>
    );
};

export default HeroAnimation;

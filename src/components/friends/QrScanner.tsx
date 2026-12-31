import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { parseHandle } from '../../lib/handle';
import { readQr } from '../../lib/qr';

/** Kamerabild, bis ein PartyBox-Code erkannt ist. Wird erst beim Scannen geladen (eigenes Bundle). */
export default function QrScanner({ onFound }: { onFound: (handle: string) => void }) {
    const video = useRef<HTMLVideoElement>(null);
    const [problem, setProblem] = useState('');
    const found = useEffectEvent(onFound);

    useEffect(() => {
        let stopped = false;
        let stream: MediaStream | undefined;
        let timer: ReturnType<typeof setTimeout>;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const look = () => {
            const el = video.current;
            if (stopped || !el || !ctx) return;
            if (el.videoWidth) {
                // 640 Pixel reichen zum Lesen und halten ältere Handys flüssig.
                const scale = Math.min(1, 640 / Math.max(el.videoWidth, el.videoHeight));
                canvas.width = el.videoWidth * scale;
                canvas.height = el.videoHeight * scale;
                ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
                const person = parseHandle(readQr(ctx.getImageData(0, 0, canvas.width, canvas.height)));
                if (person) return found(`${person.username}#${person.discriminator}`);
            }
            timer = setTimeout(look, 150);
        };

        (async () => {
            try {
                if (!navigator.mediaDevices) throw new Error('Keine Kamera (nur über HTTPS)');
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                if (stopped || !video.current) return stream.getTracks().forEach((t) => t.stop());
                video.current.srcObject = stream;
                await video.current.play();
                look();
            } catch (err) {
                console.warn('Kamera nicht verfügbar:', err);
                if (!stopped) setProblem('Die Kamera lässt sich nicht öffnen. Erlaube sie in den Einstellungen oder gib den Namen ein.');
            }
        })();

        return () => {
            stopped = true;
            clearTimeout(timer);
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, []);

    if (problem) return <p role="alert" className="text-red-300">{problem}</p>;
    return <video ref={video} playsInline muted aria-label="Kamerabild" className="aspect-square w-full rounded-2xl bg-slate-950 object-cover" />;
}

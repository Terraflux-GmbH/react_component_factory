import { useRef, useEffect } from 'react';
import { resolveAsset } from '../assetResolver';

interface AssetVideoProps {
  filename: string;
  className?: string;
}

function AssetVideo({ filename, className }: AssetVideoProps) {
  const { src, fallback } = resolveAsset(filename);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    const handleError = () => {
      if (video.src !== window.location.origin + fallback) {
        video.src = fallback;
        video.load();
      }
    };

    video.addEventListener('error', handleError);
    return () => video.removeEventListener('error', handleError);
  }, [fallback]);

  return (
    <video
      ref={ref}
      src={src}
      className={className}
      controls
      playsInline
    />
  );
}

export default AssetVideo;

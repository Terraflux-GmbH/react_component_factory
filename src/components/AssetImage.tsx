import { resolveAsset } from '../assetResolver';

interface AssetImageProps {
  filename: string;
  alt?: string;
  className?: string;
}

function AssetImage({ filename, alt = '', className }: AssetImageProps) {
  const { src, fallback } = resolveAsset(filename);

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={(e) => {
        if (e.currentTarget.src !== window.location.origin + fallback) {
          e.currentTarget.src = fallback;
        }
      }}
    />
  );
}

export default AssetImage;

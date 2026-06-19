import { useTranslation } from 'react-i18next';
import heroKeys from './hero.i18n';
import AssetVideo from '../AssetVideo';
import styles from './Hero.module.css';
import { useRegistry } from '../ComponentRegistry';

export interface HeroProps {
  onPrimary: () => void;
  onSecondary: () => void;
}

// Visual assets — theme override: productops-themes/hero-demo.mp4
//                 default:        public/hero-demo.mp4
const ASSETS = {
  demo: 'hero-demo.mp4',
} as const;

function Hero({ onPrimary, onSecondary }: HeroProps) {
  const { t } = useTranslation();

    useRegistry(
    "hero",
    () => ({
      metadata: {
        componentType: "hybrid"
      },
      state: {
        "not_yet_identified": null
      }
    })
  );

  return (
    <section className={styles.section}>

      {/* Decorative side accents */}
      <div className={styles.accentLeft} />
      <div className={styles.accentRight} />

      <div className={styles.inner}>

        {/* Headline */}
        <h1 className={styles.headline}>
          {t(heroKeys.headline)}
        </h1>

        {/* Subtitle */}
        <p className={styles.subtitle}>
          {t(heroKeys.subtitle)}
        </p>

        {/* CTAs */}
        <div className={styles.ctas}>
          <button onClick={onSecondary} className={styles.ctaSecondary}>
            <span className={styles.ctaIcon} />
            {t(heroKeys.cta.secondary)}
          </button>
          <button onClick={onPrimary} className={styles.ctaPrimary}>
            {t(heroKeys.cta.primary)}
          </button>
        </div>

        {/* Media */}
        <div className={styles.media}>
          <AssetVideo filename={ASSETS.demo} />
        </div>

      </div>
    </section>
  );
}

export default Hero;

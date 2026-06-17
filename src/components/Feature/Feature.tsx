import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import featureKeys from './feature.i18n';
import AssetImage from '../AssetImage';
import styles from './Feature.module.css';
import { useRegistry } from '../ComponentRegistry';

export interface FeatureProps {
  onLearnMore: (itemIndex: number) => void;
}

// Visual assets — theme override: productops-themes/feature-laptop.png
//                 default:        public/feature-laptop.png
const ASSETS = {
  laptopMockup: 'feature-laptop.png',
} as const;

const ITEMS = [
  {
    titleKey: featureKeys.items.planning.title,
    descriptionKey: featureKeys.items.planning.description,
    ctaKey: featureKeys.items.planning.cta,
  },
  {
    titleKey: featureKeys.items.destinations.title,
    descriptionKey: featureKeys.items.destinations.description,
    ctaKey: featureKeys.items.destinations.cta,
  },
  {
    titleKey: featureKeys.items.optimize.title,
    descriptionKey: featureKeys.items.optimize.description,
    ctaKey: featureKeys.items.optimize.cta,
  },
];

function Feature({ onLearnMore }: FeatureProps) {
  const { t } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);

   useRegistry(
    "feature",
    () => ({
      metadata: {
        componentType: "hybrid"
      },
      state: {
        activeIndex
      }
    })
  );

  return (
    <section className={styles.section}>
      <div className={styles.inner}>

        {/* Top text */}
        <div className={styles.topText}>
          <span className={styles.label}>{t(featureKeys.label)}</span>
          <h2 className={styles.heading}>{t(featureKeys.heading)}</h2>
          <p className={styles.subtitle}>{t(featureKeys.subtitle)}</p>
        </div>

        {/* Two column body */}
        <div className={styles.body}>

          {/* Feature list */}
          <div className={styles.featureList}>
            {ITEMS.map((item, index) => (
              <div
                key={item.titleKey}
                onClick={() => setActiveIndex(index)}
                className={[
                  styles.featureItem,
                  activeIndex === index ? styles.featureItemActive : styles.featureItemInactive,
                ].join(' ')}
              >
                <h3 className={[
                  styles.featureTitle,
                  activeIndex === index ? styles.featureTitleActive : '',
                ].join(' ')}>
                  {t(item.titleKey)}
                </h3>
                <p className={styles.featureDescription}>{t(item.descriptionKey)}</p>
                <button
                  onClick={(e) => { e.stopPropagation(); onLearnMore(index); }}
                  className={styles.featureCta}
                >
                  {t(item.ctaKey)} →
                </button>
              </div>
            ))}
          </div>

          {/* Laptop mockup — owned by this component */}
          <div className={styles.media}>
            <AssetImage filename={ASSETS.laptopMockup} />
          </div>

        </div>
      </div>
    </section>
  );
}

export default Feature;

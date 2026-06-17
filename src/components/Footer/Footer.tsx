import { useTranslation } from 'react-i18next';
import footerKeys from './footer.i18n';
import styles from './Footer.module.css';
import { useRegistry } from '../ComponentRegistry';

export interface FooterProps {
  onHelpClick: () => void;
}

interface FooterColumn {
  headingKey: string;
  links: { key: string; href: string }[];
}

// Static data — module level, no need to recreate on render
const COLUMNS: FooterColumn[] = [
  {
    headingKey: footerKeys.columns.product.heading,
    links: [
      { key: footerKeys.columns.product.overview, href: '/products/overview' },
      { key: footerKeys.columns.product.support, href: '/support' },
      { key: footerKeys.columns.product.pricing, href: '/pricing' },
    ],
  },
  {
    headingKey: footerKeys.columns.company.heading,
    links: [
      { key: footerKeys.columns.company.about, href: '/about' },
      { key: footerKeys.columns.company.careers, href: '/careers' },
      { key: footerKeys.columns.company.contact, href: '/contact' },
    ],
  },
  {
    headingKey: footerKeys.columns.legal.heading,
    links: [
      { key: footerKeys.columns.legal.terms, href: '/legal/terms' },
      { key: footerKeys.columns.legal.privacy, href: '/legal/privacy' },
      { key: footerKeys.columns.legal.cookies, href: '/legal/cookies' },
      { key: footerKeys.columns.legal.refunds, href: '/legal/refunds' },
      { key: footerKeys.columns.legal.licenses, href: '/legal/licenses' },
    ],
  },
];

// Icons — /public/icons/ only, no theme override
const SOCIAL_LINKS = [
  { label: 'X',        icon: '/icons/x.svg',       href: 'https://x.com/dreamvoyage' },
  { label: 'LinkedIn', icon: '/icons/linkedin.svg', href: 'https://linkedin.com/company/dreamvoyage' },
  { label: 'GitHub',   icon: '/icons/github.svg',   href: 'https://github.com/dreamvoyage' },
  { label: 'Figma',    icon: '/icons/figma.svg',    href: 'https://figma.com/@dreamvoyage' },
] as const;

function Footer({ onHelpClick }: FooterProps) {
  const { t } = useTranslation();

  useRegistry(
    "footer",
    () => ({
      metadata: {
        componentType: "hybrid"
      },
      state: {
        "not_yet_identified": null// placeholder for future state if needed
      }
    })
  );

  return (
    <footer className={styles.footer}>

      {/* Link columns */}
      <div className={styles.columns}>
        {COLUMNS.map((col) => (
          <div key={col.headingKey} className={styles.column}>
            <span className={styles.columnHeading}>{t(col.headingKey)}</span>
            {col.links.map((link) => (
              <a key={link.key} href={link.href} className={styles.columnLink}>
                {t(link.key)}
              </a>
            ))}
          </div>
        ))}
      </div>

      {/* Divider */}
      <hr className={styles.divider} />

      {/* Bottom bar */}
      <div className={styles.bottom}>
        <span className={styles.copyright}>{t(footerKeys.bottom.copyright)}</span>

        <div className={styles.socialLinks}>
          {SOCIAL_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              aria-label={link.label}
              target="_blank"
              rel="noreferrer"
              className={styles.socialLink}
            >
              <img src={link.icon} alt={link.label} className={styles.socialIcon} />
            </a>
          ))}
        </div>

        <button onClick={onHelpClick} className={styles.helpButton}>
          {t(footerKeys.bottom.help)} ⓘ
        </button>
      </div>

    </footer>
  );
}

export default Footer;

import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import headerKeys from './header.i18n';
import AssetImage from '../AssetImage';
import styles from './Header.module.css';
import { useRegistry } from '../ComponentRegistry';

export interface HeaderProps {
  onLogin: () => void;
  onSignup: () => void;
}

interface NavDropdownItem {
  key: string;
  href: string;
}

interface NavItemConfig {
  labelKey: string;
  href?: string;
  dropdown?: NavDropdownItem[];
}

// Visual assets — theme override: productops-themes/logo.svg
//                 default:        public/logo.svg
const ASSETS = {
  logo: 'logo.svg',
} as const;

// Static nav structure — module level
const NAV_ITEMS: NavItemConfig[] = [
  {
    labelKey: headerKeys.nav.products,
    dropdown: [
      { key: headerKeys.dropdown.products.overview,      href: '/products/overview' },
      { key: headerKeys.dropdown.products.features,      href: '/products/features' },
      { key: headerKeys.dropdown.products.documentation, href: '/products/documentation' },
      { key: headerKeys.dropdown.products.tutorials,     href: '/products/tutorials' },
    ],
  },
  {
    labelKey: headerKeys.nav.pricing,
    href: '/pricing',
  },
  {
    labelKey: headerKeys.nav.company,
    dropdown: [
      { key: headerKeys.dropdown.company.about,    href: '/about' },
      { key: headerKeys.dropdown.company.careers,  href: '/careers' },
      { key: headerKeys.dropdown.company.news,     href: '/news' },
      { key: headerKeys.dropdown.company.support,  href: '/support' },
      { key: headerKeys.dropdown.company.contact,  href: '/contact' },
    ],
  },
];

function Header({ onLogin, onSignup }: HeaderProps) {
  const { t } = useTranslation();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);

  useRegistry(
    "header",
    () => ({
      metadata: {
        componentType: "hybrid"
      },
      state: {
        openMenu
      }
    })
  );

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  return (
    <header ref={ref} className={styles.header}>

      {/* Logo */}
      <a href="/" className={styles.logo}>
        <AssetImage filename={ASSETS.logo} alt="DreamVoyage" className={styles.logoIcon} />
        {t(headerKeys.logo)}
      </a>

      {/* Nav */}
      <nav className={styles.nav}>
        {NAV_ITEMS.map((item) => (
          <div key={item.labelKey} className={styles.navItem}>
            {item.dropdown ? (
              <>
                <button
                  className={styles.navButton}
                  onClick={() => setOpenMenu(openMenu === item.labelKey ? null : item.labelKey)}
                >
                  {t(item.labelKey)}
                  <span className={styles.navCaret}>
                    {openMenu === item.labelKey ? '▲' : '▼'}
                  </span>
                </button>

                {openMenu === item.labelKey && (
                  <div className={styles.dropdown}>
                    {item.dropdown.map((link) => (
                      <a key={link.key} href={link.href} className={styles.dropdownLink}>
                        {t(link.key)}
                      </a>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <a href={item.href} className={styles.navLink}>
                {t(item.labelKey)}
              </a>
            )}
          </div>
        ))}
      </nav>

      {/* Actions */}
      <div className={styles.actions}>
        <button onClick={onLogin} className={styles.loginButton}>
          {t(headerKeys.actions.login)}
        </button>
        <button onClick={onSignup} className={styles.signupButton}>
          {t(headerKeys.actions.signup)}
        </button>
      </div>

    </header>
  );
}

export default Header;

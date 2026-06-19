const headerKeys = {
  logo: 'header.logo',
  nav: {
    products: 'header.nav.products',
    pricing: 'header.nav.pricing',
    company: 'header.nav.company',
  },
  dropdown: {
    products: {
      overview: 'header.dropdown.products.overview',
      features: 'header.dropdown.products.features',
      documentation: 'header.dropdown.products.documentation',
      tutorials: 'header.dropdown.products.tutorials',
    },
    company: {
      about: 'header.dropdown.company.about',
      careers: 'header.dropdown.company.careers',
      news: 'header.dropdown.company.news',
      support: 'header.dropdown.company.support',
      contact: 'header.dropdown.company.contact',
    },
  },
  actions: {
    login: 'header.actions.login',
    signup: 'header.actions.signup',
  },
} as const;

export default headerKeys;
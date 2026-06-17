const footerKeys = {
  columns: {
    product: {
      heading: 'footer.product.heading',
      overview: 'footer.product.overview',
      support: 'footer.product.support',
      pricing: 'footer.product.pricing',
    },
    company: {
      heading: 'footer.company.heading',
      about: 'footer.company.about',
      careers: 'footer.company.careers',
      contact: 'footer.company.contact',
    },
    legal: {
      heading: 'footer.legal.heading',
      terms: 'footer.legal.terms',
      privacy: 'footer.legal.privacy',
      cookies: 'footer.legal.cookies',
      refunds: 'footer.legal.refunds',
      licenses: 'footer.legal.licenses',
    },
  },
  bottom: {
    copyright: 'footer.bottom.copyright',
    help: 'footer.bottom.help',
  },
} as const;

export default footerKeys;

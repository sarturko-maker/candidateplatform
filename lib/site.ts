// The site has no final name yet. This is the only place that says it.
export const siteName = 'Contract test';

// Where "Contact us" goes. A made-up address until the site has one of its own.
export const contactEmail = () => process.env.CONTACT_EMAIL || 'contact@site.example';

// The site's own address, for links in emails. It is a setting, and never taken
// from the request, because a forged request could then send someone a sign-in
// link that leads to another site.
export const siteAddress = () => process.env.SITE_URL || 'http://localhost:3000';

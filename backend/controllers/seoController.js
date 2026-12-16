import Product from '../models/Product.js';
import productDepartments from '../data/productDepartments.js';

const getStoreUrl = () => (process.env.CLIENT_URL || 'https://dhaaga-studio-x.vercel.app').replace(/\/+$/, '');

const escapeXml = (value) => String(value).replace(/[<>&'"]/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '\'': '&apos;',
  '"': '&quot;',
})[character]);

export const buildSitemapXml = (products, storeUrl = getStoreUrl()) => {
  const entries = new Map();
  const addUrl = (path, updatedAt) => {
    const loc = `${storeUrl}${path}`;
    entries.set(loc, { loc, updatedAt });
  };

  [
    '',
    '/contact',
    '/hot-sale',
    '/most-recommended',
    '/guides',
    '/guides/small-home-storage-ideas',
    '/guides/how-to-choose-clothes-online',
    '/guides/build-a-versatile-everyday-wardrobe',
  ].forEach((path) => addUrl(path));
  productDepartments.forEach((department) => {
    addUrl(`/departments/${encodeURIComponent(department.slug)}`);
    department.subcategories.forEach(({ slug }) => {
      addUrl(`/departments/${encodeURIComponent(department.slug)}/${encodeURIComponent(slug)}`);
    });
  });
  products.forEach((product) => {
    if (typeof product.slug === 'string' && product.slug.trim()) {
      addUrl(`/products/${encodeURIComponent(product.slug)}`, product.updatedAt);
    }
  });

  const urls = [...entries.values()].map(({ loc, updatedAt }) => {
    const lastmod = updatedAt && Number.isFinite(new Date(updatedAt).getTime())
      ? `\n    <lastmod>${new Date(updatedAt).toISOString()}</lastmod>`
      : '';
    return `  <url>\n    <loc>${escapeXml(loc)}</loc>${lastmod}\n  </url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
};

export const getSitemap = async (_req, res, next) => {
  try {
    const products = await Product.find({
      isActive: true,
      approvalStatus: { $nin: ['pending', 'rejected'] },
    })
      .select('slug updatedAt')
      .lean();
    return res
      .status(200)
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=0, s-maxage=3600')
      .send(buildSitemapXml(products));
  } catch (error) {
    return next(error);
  }
};

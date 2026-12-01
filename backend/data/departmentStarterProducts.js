import productDepartments from './productDepartments.js'

const imageUrl = (photoId) =>
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=1000&q=85`

const starterItems = [
  { department: 'womenswear', category: 'Kurtas & Tunics', name: 'Sage Cotton Everyday Kurta', image: 'photo-1581044777550-4cfa60707c03', price: 4290, description: 'A relaxed everyday kurta in a soft sage palette, finished with a clean neckline and easy side slits.' },
  { department: 'womenswear', category: 'Dresses', name: 'Sunday Garden Midi Dress', image: 'photo-1594633312681-425c7b97ccd1', price: 5890, description: 'An easy midi silhouette with a softly defined waist, made for slow weekends and simple plans.' },
  { department: 'womenswear', category: 'Tops & Blouses', name: 'Linen Blend Button Blouse', image: 'photo-1483985988355-763728e1935b', price: 3490, description: 'A breathable button-front blouse with a neat collar and a versatile shape for everyday styling.' },
  { department: 'womenswear', category: 'Co-ord Sets', name: 'Sandstone Co-ord Set', image: 'photo-1529139574466-a303027c1d8b', price: 6490, description: 'A coordinated two-piece look in a warm neutral shade, designed to feel polished without the effort.' },
  { department: 'womenswear', category: 'Modest Wear', name: 'Everyday Layered Tunic', image: 'photo-1515886657613-9f3515b0c78f', price: 3990, description: 'A modest longline tunic with a comfortable drape and thoughtful coverage for everyday wear.' },
  { department: 'womenswear', category: 'Dupattas & Shawls', name: 'Soft Printed Lawn Dupatta', image: 'photo-1483985988355-763728e1935b', price: 1990, description: 'A lightweight printed dupatta that adds an easy layer of colour to everyday and occasion looks.' },
  { department: 'kids', category: 'Baby & Toddler', name: 'Little Cloud Cotton Set', image: 'photo-1519689680058-324335c77eba', price: 2490, description: 'A soft, easy-change cotton set with a gentle everyday fit for little explorers.' },
  { department: 'kids', category: "Boys' Wear", name: 'Playday Cotton Tee', image: 'photo-1519238263530-99bdd11df2ea', price: 1590, description: 'A comfortable crew-neck tee with a playful print and room to move through busy days.' },
  { department: 'kids', category: "Girls' Wear", name: 'Daisy Day Dress', image: 'photo-1516627145497-ae6968895b74', price: 2290, description: 'A light, twirl-friendly dress with a cheerful floral pattern for playdates and family days.' },
  { department: 'kids', category: "Kids' Shoes", name: 'Tiny Steps Everyday Sneakers', image: 'photo-1514989940723-e8e51635b782', price: 2990, description: 'Lightweight everyday sneakers with a flexible feel and a secure fit for little feet.' },
  { department: 'kids', category: 'School Essentials', name: 'Ready Set School Backpack', image: 'photo-1503676260728-1c00da094a0b', price: 2490, description: 'A practical lightweight backpack with an easy-access front pocket for school-day essentials.' },
  { department: 'kids', category: 'Toys & Play', name: 'Woodland Shape Stacker', image: 'photo-1560961911-ba7ef651a56c', price: 1790, description: 'A colourful stacking toy for hands-on play, sorting, and little moments of discovery.' },
  { department: 'home-decor', category: 'Wall Decor', name: 'Botanical Line Art Print', image: 'photo-1618221195710-dd6b41faaea6', price: 1590, description: 'A calm botanical print that brings a soft, considered focal point to a bedroom or living space.' },
  { department: 'home-decor', category: 'Lighting', name: 'Warm Glow Table Lamp', image: 'photo-1507473885765-e6ed057f782c', price: 4990, description: 'A compact table lamp with a warm ambient glow for bedside tables, reading corners, and desks.' },
  { department: 'home-decor', category: 'Cushions & Throws', name: 'Textured Cotton Cushion Pair', image: 'photo-1616486338812-3dadae4b4ace', price: 2790, description: 'A pair of textured cushion covers that add a relaxed layer to sofas, chairs, and beds.' },
  { department: 'home-decor', category: 'Rugs & Carpets', name: 'Handwoven Jute Accent Rug', image: 'photo-1600210492486-724fe5c67fb0', price: 5290, description: 'A natural-look accent rug with a tactile weave for entryways, bedside spaces, and cosy corners.' },
  { department: 'home-decor', category: 'Table Decor', name: 'Sculpted Ceramic Vase', image: 'photo-1616486029423-aaa4789e8c9a', price: 1890, description: 'A sculpted ceramic-look vase that stands beautifully on its own or styled with dried stems.' },
  { department: 'home-decor', category: 'Storage & Organizers', name: 'Woven Everyday Storage Basket', image: 'photo-1615874694520-474822394e73', price: 2390, description: 'A versatile woven basket for keeping throws, toys, and everyday bits neatly gathered.' },
  { department: 'home-appliances', category: 'Kitchen Appliances', name: 'Compact Hand Blender', image: 'photo-1556911220-bff31c812dba', price: 3990, description: 'A compact hand blender for quick smoothies, sauces, and simple everyday kitchen prep.' },
  { department: 'home-appliances', category: 'Cleaning Appliances', name: 'Lightweight Home Vacuum', image: 'photo-1558317374-067fb5f30001', price: 12900, description: 'A lightweight vacuum concept for quick everyday clean-ups around the home.' },
  { department: 'home-appliances', category: 'Cooling & Heating', name: 'Quiet Desk Air Cooler', image: 'photo-1585771724684-38269d6639fd', price: 5990, description: 'A compact personal cooling unit designed for a desk, bedside table, or small workspace.' },
  { department: 'home-appliances', category: 'Laundry Appliances', name: 'Smooth Press Steam Iron', image: 'photo-1626806787461-102c1bfaaea1', price: 3790, description: 'A practical steam iron with a smooth-glide plate for crisp everyday clothes and linens.' },
  { department: 'home-appliances', category: 'Personal Care Appliances', name: 'Ionic Airflow Hair Dryer', image: 'photo-1522335789203-aabd1fc54bc9', price: 4590, description: 'A comfortable-to-hold hair dryer with multiple airflow settings for an easy daily routine.' },
  { department: 'home-appliances', category: 'Smart Home', name: 'Connected Mini Smart Plug', image: 'photo-1558002038-1055907df827', price: 2490, description: 'A compact smart plug concept for convenient control of compatible home devices.' },
  { department: 'accessories', category: 'Bags & Backpacks', name: 'Everyday Canvas Carryall', image: 'photo-1548036328-c9fa89d128fa', price: 2490, description: 'A roomy canvas carryall with an easy shoulder drop for errands, work, and weekend plans.' },
  { department: 'accessories', category: 'Wallets', name: 'Slim Fold Everyday Wallet', image: 'photo-1622560480654-d96214fdc887', price: 1890, description: 'A slim-fold wallet with tidy card slots and a compact shape that slips into everyday bags.' },
  { department: 'accessories', category: 'Belts', name: 'Classic Adjustable Belt', image: 'photo-1624222247344-550fb8b50c81', price: 1690, description: 'A versatile adjustable belt with a clean buckle, made to finish everyday outfits with ease.' },
  { department: 'accessories', category: 'Watches', name: 'Minimal Dial Everyday Watch', image: 'photo-1524592094714-0f0654e20314', price: 5990, description: 'A minimal dial watch with a simple profile that works from weekday routines to evenings out.' },
  { department: 'accessories', category: 'Jewelry', name: 'Polished Everyday Studs', image: 'photo-1515562141207-7a88fb7ce338', price: 1290, description: 'A refined pair of lightweight stud earrings for a subtle, easy-to-style everyday finish.' },
  { department: 'accessories', category: 'Scarves & Hats', name: 'Soft Printed Everyday Scarf', image: 'photo-1601924994987-69e26d50dc26', price: 1790, description: 'A soft printed scarf that adds a gentle accent and an extra layer on cooler days.' },
]

const departmentStarterProducts = starterItems.map((item, index) => {
  const department = productDepartments.find(({ slug }) => slug === item.department)
  const subcategory = department?.subcategories.find(({ name }) => name === item.category)
  const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const { image, ...product } = item

  if (!department || !subcategory) {
    throw new Error(`Starter product "${item.name}" does not match the department catalog.`)
  }

  return {
    ...product,
    slug,
    features: ['Selected for everyday use', 'Easy to style and care for', 'Thoughtful practical details'],
    uses: [`Everyday ${item.category.toLowerCase()}`],
    material: 'See product label for material details',
    dimensions: 'Product dimensions vary by size or style',
    careInstructions: 'Follow the product label and care instructions.',
    brand: 'Dhaaga',
    imageUrl: imageUrl(image),
    catalogImageVersion: 1,
    compareAtPrice: 0,
    stock: 8 + (index % 5),
    rating: 4.7,
    isActive: true,
    isFeatured: index % 6 === 0,
  }
})

export default departmentStarterProducts
